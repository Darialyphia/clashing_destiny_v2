import { waitFor } from '@game/shared';
import { CARDS_DICTIONARY } from '../card/sets';
import { Game, type GameOptions, type SerializedGame } from '../game/game';
import { GAME_PHASES } from '../game/game.enums';
import { GAME_EVENTS } from '../game/game.events';
import { createGameReplay, type GameReplay } from '../game/replay';
import { InputError } from '../input/input-errors';
import { AISystem } from './ai.system';

// how long the last inputs of a saved match can take to end the game, once they have all been sent
const SAVED_MATCH_END_TIMEOUT_MS = 2_000;

export type AIMatchOptions = Pick<GameOptions, 'players' | 'rngSeed'>;

export type AIMatchCallbacks = {
  // the turn that just started, from 1
  onTurnStart?: (turn: number) => void;
};

/** A match saved by the llm-match script */
export type SavedMatch = {
  replay: SerializedGame;
  // by player id
  victoryPoints: Record<string, number>;
  contestants: Record<string, { controller: string; deck: string }>;
};

// a move the engine refused changes nothing, but its error would be shown to the viewer
const withoutErrors = (replay: GameReplay): GameReplay => ({
  ...replay,
  snapshots: replay.snapshots.map(snapshot => ({
    ...snapshot,
    events: snapshot.events.filter(event => event.eventName !== GAME_EVENTS.ERROR)
  }))
});

const recordMatch = (
  options: Pick<GameOptions, 'id' | 'players' | 'rngSeed' | 'history'>,
  { onTurnStart }: AIMatchCallbacks
) => {
  const game = new Game({
    ...options,
    overrides: { cardPool: CARDS_DICTIONARY },
    enableSnapshots: true
  });
  const replay = new Promise<GameReplay>((resolve, reject) => {
    game.on(GAME_EVENTS.ERROR, ({ data: { error } }) => {
      if (!(error instanceof InputError)) reject(error);
    });
    game.on(GAME_EVENTS.TURN_START, () => {
      onTurnStart?.(game.turnSystem.elapsedTurns + 1);
    });
    game.on(GAME_EVENTS.NEW_SNAPSHOT, () => {
      if (game.gamePhaseSystem.getState() !== GAME_PHASES.GAME_END) return;
      resolve(withoutErrors(createGameReplay(game)));
    });
  });
  return { game, replay };
};

/**
 * Plays a whole game between two AIs, as fast as possible, and returns its recording.
 */
export const playAIMatch = async (
  options: AIMatchOptions,
  callbacks: AIMatchCallbacks = {}
): Promise<GameReplay> => {
  const { game, replay } = recordMatch({ ...options, id: 'ai-match' }, callbacks);
  const players = options.players.map(
    ({ id }) => new AISystem(game, id, { minMoveDuration: 0 })
  );
  // before the game starts, so that they see the mulligan
  players.forEach(player => player.initialize());
  try {
    // not awaited first: an error during the initialization must be reported too
    const [result] = await Promise.all([replay, game.initialize()]);
    return result;
  } finally {
    players.forEach(player => player.shutdown());
    game.shutdown();
  }
};

/**
 * Plays the inputs of a saved match again and returns its recording.
 * Throws if the game goes differently, which happens when the engine or the cards changed since.
 */
export const recordSavedMatch = async (
  { replay: saved, victoryPoints, contestants }: SavedMatch,
  callbacks: AIMatchCallbacks = {}
): Promise<GameReplay> => {
  const players = saved.initialState.players.map(player => {
    const contestant = contestants[player.id];
    return contestant
      ? { ...player, name: `${contestant.controller} (${contestant.deck})` }
      : player;
  }) as GameOptions['players'];
  const { game, replay } = recordMatch(
    {
      id: saved.initialState.id,
      rngSeed: saved.initialState.rngSeed,
      players,
      history: saved.history
    },
    callbacks
  );

  try {
    const result = await Promise.race([
      replay,
      game.initialize().then(() => waitFor(SAVED_MATCH_END_TIMEOUT_MS))
    ]);
    const isSameResult = game.playerSystem.players.every(
      player => player.victoryPoints === victoryPoints[player.id]
    );
    if (!result || !isSameResult) {
      throw new Error(
        'This match does not play out the same way anymore: the engine or its cards changed since it was saved.'
      );
    }
    return result;
  } finally {
    game.shutdown();
  }
};
