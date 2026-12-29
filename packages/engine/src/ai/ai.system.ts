import type { Game } from '../game/game';
import { GAME_EVENTS } from '../game/game.events';
import type { SerializedInput } from '../input/input-system';
import { GAME_PHASES } from '../game/game.enums';
import { waitFor } from '@game/shared';
import { AIMoveEvaluator, type AIMove } from './ai-move-evaluator';
import { AI_SCORE } from './ai-score';
import { match } from 'ts-pattern';

export type { AIMove } from './ai-move-evaluator';

// a move is never played sooner than this after the snapshot asking for it, so a human can follow the AI's moves
export const AI_MIN_MOVE_DURATION_MS = 1000;
// the AI surrenders if it has not played a move this long after a snapshot asking for one
export const AI_MOVE_TIMEOUT_MS = 15_000;

export type AISystemOptions = {
  minMoveDuration?: number;
  moveTimeout?: number;
  solvingKind?: AISolvingKind;
  // from 0 to 1, for an easier opponent: how often it plays its second or third best move instead of the best one
  mistakeChance?: number;
  // awaited before each move, on top of minMoveDuration: a mission lets the player see the last move first.
  // The timeout doesn't run meanwhile
  beforeMove?: () => Promise<void>;
};

export type AISolvingKind = 'heuristics' | 'random';
export class AISystem {
  private readonly minMoveDuration: number;
  private readonly moveTimeout: number;
  // shares cancelledPlays: it skips what the AI backed out of this turn
  private readonly evaluator: AIMoveEvaluator;

  private readonly solvingKind: AISolvingKind;

  private readonly mistakeChance: number;

  private readonly beforeMove: AISystemOptions['beforeMove'];

  constructor(
    private game: Game,
    private playerId: string,
    {
      minMoveDuration = AI_MIN_MOVE_DURATION_MS,
      moveTimeout = AI_MOVE_TIMEOUT_MS,
      solvingKind = 'heuristics',
      mistakeChance = 0,
      beforeMove
    }: AISystemOptions = {}
  ) {
    this.minMoveDuration = minMoveDuration;
    this.moveTimeout = moveTimeout;
    this.solvingKind = solvingKind;
    this.mistakeChance = mistakeChance;
    this.beforeMove = beforeMove;
    this.evaluator = new AIMoveEvaluator(game, playerId, {
      cancelledPlays: this.cancelledPlays
    });
  }

  get player() {
    return this.game.playerSystem.getPlayerById(this.playerId)!;
  }

  get isActive() {
    return this.game.activePlayers.map(p => p.id).includes(this.playerId);
  }

  // ids of the cards and abilities whose use the AI cancelled this turn
  private cancelledPlays = new Set<string>();

  private unsubscribers: Array<() => void> = [];

  // identifies the latest snapshot the AI reacted to: a move decided for an older one is dropped
  private decisionId = 0;

  private timeoutTimer: ReturnType<typeof setTimeout> | null = null;

  private hasSurrendered = false;

  initialize() {
    this.unsubscribers.push(
      this.game.on(GAME_EVENTS.TURN_START, () => {
        this.cancelledPlays.clear();
      }),
      this.game.on(GAME_EVENTS.CANCEL_PLAY, event => {
        if (event.data.card.player.equals(this.player)) {
          this.cancelledPlays.add(event.data.card.id);
        }
      }),
      this.game.on(GAME_EVENTS.ABILITY_CANCEL_USE, event => {
        const { card, abilityId } = event.data;
        if (!card.player.equals(this.player)) return;
        const ability = card.abilityManager.getAbility(abilityId);
        if (ability) this.cancelledPlays.add(ability.id);
      }),
      // the game awaits its event listeners: waiting here would freeze it, and the AI's move would
      // produce its snapshot before the listeners after this one received the current one
      this.game.on(GAME_EVENTS.NEW_SNAPSHOT, () => {
        void this.act();
      })
    );
  }

  shutdown() {
    this.unsubscribers.forEach(unsubscribe => unsubscribe());
    this.unsubscribers = [];
    this.clearTimeout();
    // invalidates a move being decided
    this.decisionId++;
  }

  private get isGameOver() {
    return this.game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END;
  }

  /**
   * plays the best move for a snapshot, no sooner than minMoveDuration after it
   * each snapshot calls it: call it yourself only if the game was already waiting for the AI when it was initialized
   * the timeout runs from the snapshot: if no snapshot follows the AI's move (an error, a move changing nothing),
   * the AI is stuck and surrenders
   */
  async act() {
    const decisionId = ++this.decisionId;
    this.clearTimeout();
    if (this.hasSurrendered || this.isGameOver || !this.isActive) return;

    const startedAt = Date.now();
    this.startTimeout();

    let bestMove: AIMove | undefined;
    try {
      bestMove = this.getBestMove();
    } catch (err) {
      // the timeout surrenders: nothing else will make the AI act again
      this.game.logger.error('[AI] failed to pick a move', err);
      return;
    }
    if (!bestMove) return;

    // waits even without a minimum duration: a snapshot taken right after this one, before the move is played,
    // replaces this decision. Playing it at once would act twice on the same choice
    const elapsed = Date.now() - startedAt;
    await waitFor(Math.max(0, this.minMoveDuration - elapsed));
    if (this.beforeMove && decisionId === this.decisionId) {
      this.clearTimeout();
      await this.beforeMove();
      if (decisionId === this.decisionId) this.startTimeout();
    }

    // the game moved on while waiting, or the AI surrendered or was shut down
    if (decisionId !== this.decisionId || this.hasSurrendered) return;
    // not awaited: an input waiting for the AI's selection only resolves after the AI's next moves
    void this.game.dispatch(bestMove.input);
  }

  private startTimeout() {
    this.timeoutTimer = setTimeout(() => this.surrender(), this.moveTimeout);
  }

  private clearTimeout() {
    if (!this.timeoutTimer) return;
    clearTimeout(this.timeoutTimer);
    this.timeoutTimer = null;
  }

  private surrender() {
    this.timeoutTimer = null;
    if (this.hasSurrendered || this.isGameOver) return;
    this.hasSurrendered = true;
    this.game.logger.warn(
      `[AI] no move played after ${this.moveTimeout}ms: surrendering`,
      this.playerId
    );
    void this.game.dispatch({ type: 'surrender', payload: { playerId: this.playerId } });
  }

  /**
   * picks the best scoring move and plays it right away, if the AI player is the one expected to act
   */
  async playBestMove() {
    const bestMove = this.getBestMove();
    if (!bestMove) return;
    await this.game.dispatch(bestMove.input);
  }

  /**
   * the best scoring move, if the AI player is the one expected to act
   */
  getBestMove(): AIMove | undefined {
    if (!this.isActive) return;
    const possibleMoves = this.evaluator.getPossibleMoves();
    this.logDecision(possibleMoves);
    return this.pickMove(possibleMoves);
  }

  pickMove(moves: AIMove[]): AIMove | undefined {
    if (!moves.length) return;
    return match(this.solvingKind)
      .with('heuristics', () => this.pickMistake(moves) ?? moves[0])
      .with('random', () => moves[Math.floor(Math.random() * moves.length)])
      .exhaustive();
  }

  /**
   * the second or third best move, when it is time for a mistake and there is another useful one
   * it is never to pass, or to give up on a selection: an easier AI still plays
   */
  private pickMistake([, ...others]: AIMove[]): AIMove | undefined {
    if (Math.random() >= this.mistakeChance) return;
    const mistakes = others
      .slice(0, 2)
      .filter(({ input, score }) => input.type !== 'pass' && score > AI_SCORE.PASS);
    return mistakes[Math.floor(Math.random() * mistakes.length)];
  }

  /**
   * logs every move considered, best first, and the evaluation adjustments in play
   */
  private logDecision(sortedMoves: AIMove[]) {
    const [bestMove] = sortedMoves;
    const title = bestMove
      ? `[AI] ${this.playerId} plays ${this.evaluator.describeMove(bestMove.input)}`
      : `[AI] ${this.playerId} has no move`;
    this.game.logger.debug(title, {
      moves: sortedMoves.map(move => ({
        score: move.score,
        move: this.evaluator.describeMove(move.input),
        input: move.input
      })),
      evaluation: this.game.aiEvaluation.getSnapshot(this.player)
    });
  }

  onUpdate(input: SerializedInput) {
    void this.game.dispatch(input);
  }
}
