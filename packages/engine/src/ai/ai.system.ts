import { match } from 'ts-pattern';
import type { Game } from '../game/game';
import { GAME_EVENTS } from '../game/game.events';
import type { SerializedInput } from '../input/input-system';
import { INTERACTION_STATES } from '../game/game.enums';

export type AIMove = {
  input: SerializedInput;
  score: number;
};

export class AISystem {
  constructor(
    private game: Game,
    private playerId: string,
    private nextActionCallback: (action: SerializedInput) => void
  ) {}

  get player() {
    return this.game.playerSystem.getPlayerById(this.playerId)!;
  }

  get isActive() {
    return this.game.activePlayers.map(p => p.id).includes(this.playerId);
  }

  initialize() {
    this.game.on(GAME_EVENTS.NEW_SNAPSHOT, async () => {
      if (!this.isActive) return;
      const possibleMoves = this.collectPossibleMoves();
      const bestMove = possibleMoves.sort((a, b) => b.score - a.score)[0];
      await this.game.dispatch(bestMove.input);
    });
  }

  onUpdate(input: SerializedInput) {
    void this.game.dispatch(input);
  }

  private collectPossibleMoves() {
    const moves: AIMove[] = [];
    const interactionCtx = this.game.interaction.getContext();
    match(interactionCtx)
      .with({ state: INTERACTION_STATES.IDLE }, ctx => {
        return [
          {
            input: {
              type: 'pass',
              payload: {
                playerId: this.playerId
              }
            },
            score: 0.01
          }
        ];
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
        const choices = this.game.cardSystem.getAllCardsInPlay();
        const [bestChoice] = choices.sort((a, b) => {
          const aScore = ctx.ctx.aiHints.shouldPick(a, this.game, this.player, ctx.ctx);
          const bScore = ctx.ctx.aiHints.shouldPick(b, this.game, this.player, ctx.ctx);
          return bScore - aScore;
        });
        moves.push({
          input: {
            type: 'selectCardOnBoard',
            payload: {
              playerId: this.playerId,
              cardId: bestChoice.id
            }
          },
          score: 100
        });
      })
      .with({ state: INTERACTION_STATES.SELECTING_SPACE_ON_BOARD }, ctx => {
        const spaces = this.game.boardSystem.boardSpaces;
        const [bestSpace] = spaces.sort((a, b) => {
          const aScore = ctx.ctx.aiHints.shouldPick(a, this.game, this.player, ctx.ctx);
          const bScore = ctx.ctx.aiHints.shouldPick(b, this.game, this.player, ctx.ctx);
          return bScore - aScore;
        });
        moves.push({
          input: {
            type: 'selectSpaceOnBoard',
            payload: {
              playerId: this.playerId,
              id: bestSpace.id
            }
          },
          score: 100
        });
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
}
