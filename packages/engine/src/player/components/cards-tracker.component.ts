import { isMinion } from '../../card/card-utils';
import { CARD_KINDS, type CardKind } from '../../card/card.enums';
import type { AnyCard } from '../../card/entities/card.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import type { Player } from '../player.entity';

export type PlayedCard<T extends AnyCard = AnyCard> = {
  player: Player; // the player whose turn it was when the card was played
  card: T;
};

export class CardTrackerComponent {
  private cardsPlayedByGameTurn = new Map<number, PlayedCard[]>();
  private cardsDestroyedByGameTurn = new Map<number, PlayedCard[]>();

  constructor(
    private game: Game,
    private player: Player
  ) {
    game.on(GAME_EVENTS.CARD_AFTER_PLAY, event => {
      if (!event.data.card.player.equals(this.player)) return;

      const turn = game.turnSystem.elapsedTurns;
      if (!this.cardsPlayedByGameTurn.has(turn)) {
        this.cardsPlayedByGameTurn.set(turn, []);
      }
      this.cardsPlayedByGameTurn.get(turn)?.push({
        player: event.data.card.player,
        card: event.data.card
      });
    });
    game.on(GAME_EVENTS.CARD_AFTER_DESTROY, event => {
      if (!event.data.card.player.equals(this.player)) return;
      if (!isMinion(event.data.card)) return;
      const turn = game.turnSystem.elapsedTurns;
      if (!this.cardsDestroyedByGameTurn.has(turn)) {
        this.cardsDestroyedByGameTurn.set(turn, []);
      }
      this.cardsDestroyedByGameTurn.get(turn)?.push({
        player: event.data.card.player,
        card: event.data.card
      });
    });
  }

  get cardsPlayedThisGameTurn() {
    return this.cardsPlayedByGameTurn.get(this.game.turnSystem.elapsedTurns) ?? [];
  }

  get lastPlayedCard() {
    for (let turn = this.game.turnSystem.elapsedTurns; turn >= 0; turn--) {
      const turnCards = this.cardsPlayedByGameTurn.get(turn);
      const lastCard = turnCards?.at(-1);
      if (lastCard?.card.kind !== CARD_KINDS.LOCATION) {
        if (lastCard) return lastCard;
      }
    }

    return null;
  }

  get lastPlayedCardThisTurn() {
    const turn = this.game.turnSystem.elapsedTurns;
    const turnCards = this.cardsPlayedByGameTurn.get(turn);
    // locations are revealed by the game at the start of the turn, not played by the player
    return turnCards?.findLast(({ card }) => card.kind !== CARD_KINDS.LOCATION) ?? null;
  }

  get cardsDestroyedThisGameTurn() {
    return this.cardsDestroyedByGameTurn.get(this.game.turnSystem.elapsedTurns) ?? [];
  }

  getCardsPlayedThisTurnOfKind<
    TKind extends CardKind,
    TCard extends AnyCard & { kind: TKind } = AnyCard & { kind: TKind }
  >(kind: TKind): Array<PlayedCard<TCard>> {
    return this.cardsPlayedThisGameTurn.filter(card => card.card.kind === kind) as Array<
      PlayedCard<TCard>
    >;
  }

  getCardsPlayedOnTurn(turn: number, predicate?: (card: PlayedCard) => boolean) {
    const cards = this.cardsPlayedByGameTurn.get(turn) ?? [];
    if (!predicate) return cards;
    return cards.filter(predicate);
  }

  getCardsPlayedSince(turn: number) {
    const cards: PlayedCard[] = [];
    for (let i = turn; i <= this.game.turnSystem.elapsedTurns; i++) {
      const turnCards = this.cardsPlayedByGameTurn.get(i);
      if (turnCards) {
        cards.push(...turnCards);
      }
    }
    return cards;
  }

  getLastCardPlayedByKind<
    TKind extends CardKind,
    TCard extends AnyCard & { kind: TKind } = AnyCard & { kind: TKind }
  >(kind: TKind, player: Player) {
    // Iterate through turns in reverse order to find the most recent card
    for (let turn = this.game.turnSystem.elapsedTurns; turn >= 0; turn--) {
      const turnCards = this.cardsPlayedByGameTurn.get(turn);
      if (turnCards) {
        // Search in reverse order within the turn to get the last played card
        for (let i = turnCards.length - 1; i >= 0; i--) {
          const playedCard = turnCards[i];
          if (playedCard.card.kind === kind && playedCard.player.equals(player)) {
            return playedCard as PlayedCard<TCard>;
          }
        }
      }
    }
    return null;
  }
}
