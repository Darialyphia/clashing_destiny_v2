import { match } from 'ts-pattern';
import type { Game } from '../game/game';
import { GAME_EVENTS } from '../game/game.events';
import type { SerializedInput } from '../input/input-system';
import { COMBAT_STEPS, GAME_PHASES, INTERACTION_STATES } from '../game/game.enums';
import { isArtifact, isMinion } from '../card/card-utils';
import { evaluatePass } from './evaluation';
import { AI_SCORE, clampAiScore } from './ai-score';
import { waitFor } from '@game/shared';

export type AIMove = {
  input: SerializedInput;
  score: number;
};

// a move is never played sooner than this after the snapshot asking for it, so a human can follow the AI's moves
export const AI_MIN_MOVE_DURATION_MS = 1000;
// the AI surrenders if it has not played a move this long after a snapshot asking for one
export const AI_MOVE_TIMEOUT_MS = 15_000;

export type AISystemOptions = {
  minMoveDuration?: number;
  moveTimeout?: number;
};

export class AISystem {
  private readonly minMoveDuration: number;
  private readonly moveTimeout: number;

  constructor(
    private game: Game,
    private playerId: string,
    {
      minMoveDuration = AI_MIN_MOVE_DURATION_MS,
      moveTimeout = AI_MOVE_TIMEOUT_MS
    }: AISystemOptions = {}
  ) {
    this.minMoveDuration = minMoveDuration;
    this.moveTimeout = moveTimeout;
  }

  get player() {
    return this.game.playerSystem.getPlayerById(this.playerId)!;
  }

  get isActive() {
    return this.game.activePlayers.map(p => p.id).includes(this.playerId);
  }

  // cards whose play the AI cancelled this turn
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
      // the game awaits its event listeners: waiting here would freeze it, and the AI's move would
      // produce its snapshot before the listeners after this one received the current one
      this.game.on(GAME_EVENTS.NEW_SNAPSHOT, () => {
        void this.onSnapshot();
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
   * the timeout runs from the snapshot: if no snapshot follows the AI's move (an error, a move changing nothing),
   * the AI is stuck and surrenders
   */
  private async onSnapshot() {
    const decisionId = ++this.decisionId;
    this.clearTimeout();
    if (this.hasSurrendered || this.isGameOver || !this.isActive) return;

    const startedAt = Date.now();
    this.timeoutTimer = setTimeout(() => this.surrender(), this.moveTimeout);

    let bestMove: AIMove | undefined;
    try {
      bestMove = this.getBestMove();
    } catch (err) {
      // the timeout surrenders: nothing else will make the AI act again
      this.game.logger.error('[AI] failed to pick a move', err);
      return;
    }
    if (!bestMove) return;

    const elapsed = Date.now() - startedAt;
    if (elapsed < this.minMoveDuration) {
      await waitFor(this.minMoveDuration - elapsed);
    }

    // the game moved on while waiting, or the AI surrendered or was shut down
    if (decisionId !== this.decisionId || this.hasSurrendered) return;
    // not awaited: an input waiting for the AI's selection only resolves after the AI's next moves
    void this.game.dispatch(bestMove.input);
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
    const possibleMoves = this.collectPossibleMoves().map(move => ({
      ...move,
      score: clampAiScore(move.score, reason =>
        this.game.logger.warn(
          `[AI] invalid score for ${move.input.type}: ${reason}`,
          move.input
        )
      )
    }));
    // a stable sort: among equal scores, the first move listed is picked
    possibleMoves.sort((a, b) => b.score - a.score);
    const [bestMove] = possibleMoves;
    this.logDecision(possibleMoves);
    return bestMove;
  }

  /**
   * logs every move considered, best first, and the evaluation adjustments in play
   */
  private logDecision(sortedMoves: AIMove[]) {
    const [bestMove] = sortedMoves;
    const title = bestMove
      ? `[AI] ${this.playerId} plays ${this.describeMove(bestMove.input)}`
      : `[AI] ${this.playerId} has no move`;
    this.game.logger.debug(title, {
      moves: sortedMoves.map(move => ({
        score: move.score,
        move: this.describeMove(move.input),
        input: move.input
      })),
      evaluation: this.game.aiEvaluation.getSnapshot(this.player)
    });
  }

  // the input type and payload, with each card id shown next to its card name
  private describeMove(input: SerializedInput) {
    const payload = input.payload as Record<string, unknown>;
    const details = Object.entries(payload).flatMap(([key, value]) => {
      if (key === 'playerId') return [];
      const card =
        typeof value === 'string' ? this.game.cardSystem.getCardById(value) : undefined;
      return `${key}=${card ? `${card.blueprint.name} (${value})` : JSON.stringify(value)}`;
    });
    return [input.type, ...details].join(' ');
  }

  onUpdate(input: SerializedInput) {
    void this.game.dispatch(input);
  }

  private collectPossibleMoves() {
    const moves: AIMove[] = [];
    const interactionCtx = this.game.interaction.getContext();
    match(interactionCtx)
      .with({ state: INTERACTION_STATES.IDLE }, () => {
        const idleMoves = this.getIdleMoves();
        if (!idleMoves.length) {
          moves.push({
            input: {
              type: 'pass',
              payload: {
                playerId: this.playerId
              }
            },
            score: 0.01
          });
        } else {
          moves.push(...idleMoves);
        }
      })
      .with({ state: INTERACTION_STATES.ASK_QUESTION }, ctx => {
        const choices = ctx.ctx.getChoices();
        const [bestChoice] = choices.sort(
          (a, b) =>
            b.aiHints.shouldPick(this.game, this.player, a.id) -
            a.aiHints.shouldPick(this.game, this.player, b.id)
        );
        moves.push({
          input: {
            type: 'answerQuestion',
            payload: {
              playerId: this.playerId,
              id: bestChoice.id
            }
          },
          score: 100
        });
      })
      .with({ state: INTERACTION_STATES.CHOOSING_CARDS }, ctx => {
        const choices = ctx.ctx.getChoices(this.player);
        const cardsToChoose = Math.min(
          ctx.ctx.getPlayerConfig(this.player).maxChoiceCount,
          choices.length
        );
        const sortedChoices = choices.sort(
          (a, b) =>
            b.aiHints.shouldPick(this.game, this.player) -
            a.aiHints.shouldPick(this.game, this.player)
        );
        const selectedCards = sortedChoices.slice(0, cardsToChoose);
        moves.push({
          input: {
            type: 'chooseCards',
            payload: {
              playerId: this.playerId,
              indices: selectedCards.map(card => choices.indexOf(card))
            }
          },
          score: 100
        });
      })
      .with({ state: INTERACTION_STATES.REARRANGING_CARDS }, ctx => {
        moves.push({
          input: {
            type: 'commitRearrangeCards',
            payload: {
              playerId: this.playerId,
              buckets: ctx.ctx.buckets.map(bucket => ({
                id: bucket.id,
                cards: bucket.cards.map(c => c.id)
              }))
            }
          },
          score: 100
        });
      })
      .with({ state: INTERACTION_STATES.SELECTING_CARDS_ON_BOARD }, ctx => {
        moves.push(
          ...this.getSelectionExitMoves(
            ctx.ctx.canCommitSelection,
            ctx.ctx.canCancel,
            'commitCardSelection'
          )
        );
        const choices = this.game.cardSystem
          .getAllCardsInPlay()
          .filter(card => ctx.ctx.isElligible(card, ctx.ctx.selectedCards));
        for (const card of choices) {
          moves.push({
            input: {
              type: 'selectCardOnBoard',
              payload: { playerId: this.playerId, cardId: card.id }
            },
            score: ctx.ctx.aiHints.shouldPick(card, this.game, this.player, ctx.ctx)
          });
        }
      })
      .with({ state: INTERACTION_STATES.SELECTING_SPACE_ON_BOARD }, ctx => {
        moves.push(
          ...this.getSelectionExitMoves(
            ctx.ctx.canCommitSelection,
            ctx.ctx.canCancel,
            'commitSpaceSelection'
          )
        );
        const spaces = this.game.boardSystem.boardSpaces.filter(space =>
          ctx.ctx.isElligible(space, ctx.ctx.selectedSpaces)
        );
        for (const space of spaces) {
          moves.push({
            input: {
              type: 'selectSpaceOnBoard',
              payload: { playerId: this.playerId, id: space.id }
            },
            score: ctx.ctx.aiHints.shouldPick(space, this.game, this.player, ctx.ctx)
          });
        }
      })
      .with({ state: INTERACTION_STATES.CHOOSING_CHAIN_EFFECT }, () => {
        return []; // not relevant, games does not have effec tchains anymore
      })
      .with({ state: INTERACTION_STATES.USING_ABILITY }, () => {
        return []; // not relevant, abilities auto commit instantly in the current iteration of the game
      })
      .exhaustive();

    return moves;
  }

  /**
   * committing or cancelling a selection is worth as much as passing: a pick must beat it to be made
   * they are listed before the picks so that a pick only scoring as much as doing nothing is not made
   */
  private getSelectionExitMoves(
    canCommit: boolean,
    canCancel: boolean,
    commitType: 'commitCardSelection' | 'commitSpaceSelection'
  ): AIMove[] {
    const moves: AIMove[] = [];
    if (canCommit) {
      moves.push({
        input: { type: commitType, payload: { playerId: this.playerId } },
        score: AI_SCORE.PASS
      });
    }
    if (canCancel) {
      moves.push({
        input: { type: 'cancelInteraction', payload: { playerId: this.playerId } },
        score: AI_SCORE.PASS
      });
    }
    return moves;
  }

  private getIdleMoves(): AIMove[] {
    const phaseCtx = this.game.gamePhaseSystem.getContext();

    if (phaseCtx.state !== GAME_PHASES.MAIN) {
      return [];
    }

    const moves: AIMove[] = [];
    const playerId = this.playerId;
    const cardsInPlay = this.game.cardSystem
      .getAllCardsInPlay()
      .filter(card => card.player.equals(this.player));
    const minions = cardsInPlay.filter(isMinion);
    const isDeclaringAttacker =
      this.game.combatSystem.state === COMBAT_STEPS.DECLARE_ATTACKER;

    for (const minion of minions) {
      if (minion.canMoveManually) {
        for (const space of minion.potentialMoveTargets) {
          moves.push({
            input: {
              type: 'move',
              payload: {
                playerId,
                cardId: minion.id,
                zone: space.position.zone,
                index: space.position.index
              }
            },
            score: minion.blueprint.aiHints.shouldMove(this.game, minion, space)
          });
        }
      }

      if (isDeclaringAttacker) {
        for (const target of minion.potentialAttackTargets) {
          if (!target.canBeAttacked(minion)) continue;
          moves.push({
            input: {
              type: 'declareAttack',
              payload: { playerId, attackerId: minion.id, targetId: target.id }
            },
            score: minion.blueprint.aiHints.shouldAttack(this.game, minion, target)
          });
        }
      }

      if (minion.canScore) {
        moves.push({
          input: { type: 'score', payload: { playerId, minionId: minion.id } },
          score: minion.blueprint.aiHints.shouldScore(this.game, minion)
        });
      }
    }

    for (const card of cardsInPlay) {
      if (!isMinion(card) && !isArtifact(card)) continue;
      for (const ability of card.abilityManager.abilities) {
        if (!card.canUseAbility(ability.abilityId)) continue;
        moves.push({
          input: {
            type: 'declareUseCardAbility',
            payload: { playerId, cardId: card.id, abilityId: ability.abilityId }
          },
          score: ability.blueprint.aiHints.shouldUse(this.game, card as any)
        });
      }
    }

    for (const card of this.player.cardManager.hand) {
      if (!card.canPlay()) continue;
      // the AI already backed out of playing this card this turn: playing it again would loop
      if (this.cancelledPlays.has(card.id)) continue;
      moves.push({
        input: { type: 'declarePlayCard', payload: { playerId, id: card.id } },
        score: card.blueprint.aiHints.shouldPlay(this.game, card)
      });
    }

    if (this.player.hasInitiative) {
      moves.push({
        input: { type: 'pass', payload: { playerId } },
        score: evaluatePass(this.game, this.player)
      });
    }

    return moves;
  }
}
