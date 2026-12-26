import { match } from 'ts-pattern';
import type { Game } from '../game/game';
import type { SerializedInput } from '../input/input-system';
import { COMBAT_STEPS, GAME_PHASES, INTERACTION_STATES } from '../game/game.enums';
import { isArtifact, isMinion } from '../card/card-utils';
import { evaluatePass } from './evaluation';
import { getBestPlayPlan, scorePlays, type PlayCandidate } from './play-plan';
import { AI_SCORE, clampAiScore } from './ai-score';

export type AIMove = {
  input: SerializedInput;
  score: number;
};

// a move with a readable description of its input, for debugging tools
export type DescribedAIMove = AIMove & { description: string };

export type AIMoveEvaluatorOptions = {
  // ids of the cards and abilities whose use the player backed out of this turn: they are not offered again, so the AI does not loop
  cancelledPlays?: ReadonlySet<string>;
};

/**
 * lists the moves a player can make right now and scores them
 * it only reads the game: picking and playing a move is up to the caller
 */
export class AIMoveEvaluator {
  private readonly cancelledPlays: ReadonlySet<string>;

  constructor(
    private game: Game,
    private playerId: string,
    { cancelledPlays = new Set() }: AIMoveEvaluatorOptions = {}
  ) {
    this.cancelledPlays = cancelledPlays;
  }

  get player() {
    return this.game.playerSystem.getPlayerById(this.playerId)!;
  }

  get isActive() {
    return this.game.activePlayers.map(p => p.id).includes(this.playerId);
  }

  /**
   * every move the player can make, best first, or none if the player is not the one expected to act
   * a stable sort: among equal scores, the move listed first comes first
   */
  getPossibleMoves(): AIMove[] {
    if (!this.isActive) return [];
    const possibleMoves = this.collectPossibleMoves().map(move => ({
      ...move,
      score: clampAiScore(move.score, reason =>
        this.game.logger.warn(
          `[AI] invalid score for ${move.input.type}: ${reason}`,
          move.input
        )
      )
    }));
    return possibleMoves.sort((a, b) => b.score - a.score);
  }

  getDescribedPossibleMoves(): DescribedAIMove[] {
    return this.getPossibleMoves().map(move => ({
      ...move,
      description: this.describeMove(move.input)
    }));
  }

  // the input type and payload, with each card id shown next to its card name
  describeMove(input: SerializedInput) {
    const payload = input.payload as Record<string, unknown>;
    const details = Object.entries(payload).flatMap(([key, value]) => {
      if (key === 'playerId') return [];
      const card =
        typeof value === 'string' ? this.game.cardSystem.getCardById(value) : undefined;
      return `${key}=${card ? `${card.blueprint.name} (${value})` : JSON.stringify(value)}`;
    });
    return [input.type, ...details].join(' ');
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
        // sorts a copy: the indices sent are those of the choices as offered
        const sortedChoices = [...choices].sort(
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
            score: this.game.aiEvaluation.evaluate(
              'attack',
              minion.blueprint.aiHints.shouldAttack(this.game, minion, target),
              { player: minion.player, attacker: minion, target }
            )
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
        if (this.cancelledPlays.has(ability.id)) continue;
        moves.push({
          input: {
            type: 'declareUseCardAbility',
            payload: { playerId, cardId: card.id, abilityId: ability.abilityId }
          },
          score: ability.blueprint.aiHints.shouldUse(this.game, card as any)
        });
      }
    }

    const candidates: PlayCandidate[] = this.player.cardManager.hand
      // the AI already backed out of playing these cards this turn: playing them again would loop
      .filter(card => card.canPlay() && !this.cancelledPlays.has(card.id))
      .map(card => ({
        card,
        value: card.blueprint.aiHints.shouldPlay(this.game, card),
        cost: this.game.config.SHOULD_PAY_MANA ? card.manaCost : 0
      }));
    const plan = getBestPlayPlan(candidates, this.player.mana);
    const playScores = scorePlays(this.game, candidates, plan);
    for (const { card } of candidates) {
      moves.push({
        input: { type: 'declarePlayCard', payload: { playerId, id: card.id } },
        score: playScores.get(card.id)!
      });
    }

    if (this.player.hasInitiative) {
      moves.push({
        input: { type: 'pass', payload: { playerId } },
        score: evaluatePass(this.game, this.player, { heldCards: plan.cards.length })
      });
    }

    return moves;
  }
}
