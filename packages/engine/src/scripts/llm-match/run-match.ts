import type Anthropic from '@anthropic-ai/sdk';
import { AISystem } from '../../ai/ai.system';
import { CARDS_DICTIONARY } from '../../card/sets';
import { Game, type SerializedGame } from '../../game/game';
import { GAME_PHASES, type GameOverReason } from '../../game/game.enums';
import { GAME_EVENTS } from '../../game/game.events';
import { InputError } from '../../input/input-errors';
import { toPlayerDeck, type MatchDeck } from './decks';
import { LlmPlayer, type DecisionRecord } from './llm-player';
import type { Budget, Effort, ModelName } from './models';
import {
  summarizeDecisions,
  trackGameStats,
  type GameStats,
  type LlmStats
} from './stats';

export const PLAYER_IDS = ['p1', 'p2'] as const;
export type PlayerId = (typeof PLAYER_IDS)[number];

export type Controller = 'heuristic' | ModelName;
export type Contestant = { controller: Controller; deck: MatchDeck };

// the game is stuck when nothing happens for this long while no LLM is thinking
const HANG_TIMEOUT_MS = 10_000;
const CHECK_INTERVAL_MS = 50;
// the heuristic AI surrenders after its timeout: longer than any game, so that a stuck game is reported as a hang
const HEURISTIC_MOVE_TIMEOUT_MS = 2_000_000_000;

export type MatchResult = {
  // "hang", "error" and "aborted" games have no winner, and are not draws
  outcome: GameOverReason | 'hang' | 'error' | 'aborted';
  winners: PlayerId[];
  isDraw: boolean;
  victoryPoints: Record<PlayerId, number>;
  turns: number;
  durationMs: number;
  error: string | null;
  rejectedInputs: number;
  contestants: Record<PlayerId, { controller: Controller; deck: string; guide: boolean }>;
  stats: GameStats;
  llm: Partial<Record<PlayerId, LlmStats>>;
  // everything needed to replay the game, with the same version of the engine
  replay: SerializedGame;
};

export type MatchOptions = {
  seed: string;
  contestants: [Contestant, Contestant];
  effort: Effort;
  budget: Budget;
  // only needed when an LLM plays
  getClient: () => Anthropic;
  onDecision: (record: DecisionRecord) => void;
  onTurnEnd: (game: Game) => void;
};

export const runMatch = async (options: MatchOptions) => {
  const { seed, contestants } = options;
  const startedAt = Date.now();
  const game = new Game({
    id: `llm-match-${seed}`,
    rngSeed: seed,
    overrides: { cardPool: CARDS_DICTIONARY },
    players: [
      { id: 'p1', name: 'Player 1', deck: toPlayerDeck(contestants[0].deck) },
      { id: 'p2', name: 'Player 2', deck: toPlayerDeck(contestants[1].deck) }
    ]
  });

  let lastActivity = Date.now();
  let rejectedInputs = 0;
  let engineError: Error | null = null;
  let fatalError: unknown = null;
  const decisions: DecisionRecord[] = [];

  game.on(GAME_EVENTS.NEW_SNAPSHOT, () => {
    lastActivity = Date.now();
  });
  game.on(GAME_EVENTS.ERROR, ({ data: { error } }) => {
    if (error instanceof InputError) rejectedInputs++;
    else engineError = error;
  });
  game.on(GAME_EVENTS.TURN_END, () => {
    options.onTurnEnd(game);
  });

  const llmPlayers: LlmPlayer[] = [];
  const heuristicPlayers: AISystem[] = [];
  const stats = trackGameStats(game, PLAYER_IDS);
  PLAYER_IDS.forEach((playerId, index) => {
    const { controller, deck } = contestants[index];
    if (controller === 'heuristic') {
      heuristicPlayers.push(
        new AISystem(game, playerId, {
          minMoveDuration: 0,
          moveTimeout: HEURISTIC_MOVE_TIMEOUT_MS
        })
      );
      return;
    }
    llmPlayers.push(
      new LlmPlayer(game, playerId, {
        client: options.getClient(),
        model: controller,
        effort: options.effort,
        budget: options.budget,
        deck,
        opponentDeck: contestants[1 - index].deck,
        onDecision: record => {
          lastActivity = Date.now();
          decisions.push(record);
          options.onDecision(record);
        },
        onFatalError: error => {
          fatalError = error;
        }
      })
    );
  });
  [...heuristicPlayers, ...llmPlayers].forEach(player => player.initialize());
  // last, as the mulligan starts during the initialization: the players must already be listening
  await game.initialize();

  const isOver = () => game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END;
  let isHung = false;
  while (!isOver() && !engineError && !fatalError && !isHung) {
    await new Promise(resolve => setTimeout(resolve, CHECK_INTERVAL_MS));
    isHung =
      !llmPlayers.some(player => player.isThinking) &&
      Date.now() - lastActivity > HANG_TIMEOUT_MS;
  }

  [...heuristicPlayers, ...llmPlayers].forEach(player => player.shutdown());
  const replay = game.serialize();
  game.shutdown();

  const gameResult = game.gamePhaseSystem.result;
  const winners = (gameResult?.winners ?? []).map(winner => winner.id as PlayerId);
  const error = (engineError ?? fatalError) as Error | null;
  const byPlayer = <T>(getValue: (playerId: PlayerId, index: number) => T) =>
    Object.fromEntries(
      PLAYER_IDS.map((id, index) => [id, getValue(id, index)])
    ) as Record<PlayerId, T>;

  const result: MatchResult = {
    outcome:
      gameResult?.reason ?? (engineError ? 'error' : fatalError ? 'aborted' : 'hang'),
    winners: winners.length === 1 ? winners : [],
    isDraw: winners.length > 1,
    victoryPoints: byPlayer(id => game.playerSystem.getPlayerById(id)!.victoryPoints),
    turns: stats.turns.length,
    durationMs: Date.now() - startedAt,
    error: error ? (error.stack ?? String(error)) : null,
    rejectedInputs,
    contestants: byPlayer((_, index) => ({
      controller: contestants[index].controller,
      deck: contestants[index].deck.name,
      guide:
        contestants[index].controller !== 'heuristic' && !!contestants[index].deck.guide
    })),
    stats,
    llm: Object.fromEntries(
      PLAYER_IDS.filter((_, index) => contestants[index].controller !== 'heuristic').map(
        id => [id, summarizeDecisions(decisions.filter(d => d.playerId === id))]
      )
    ),
    replay
  };
  return { result, fatalError, systemPrompts: llmPlayers.map(p => p.systemPrompt) };
};
