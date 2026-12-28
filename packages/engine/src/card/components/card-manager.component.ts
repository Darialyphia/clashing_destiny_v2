import { isDefined } from '@game/shared';
import type { Game } from '../../game/game';
import type { AnyCard } from '../entities/card.entity';
import { Deck } from '../entities/deck.entity';
import { Player, type PlayerOptions } from '../../player/player.entity';
import { CARD_KINDS, CARD_LOCATIONS, type CardLocation } from '../card.enums';
import { GAME_EVENTS } from '../../game/game.events';
import { PlayerDrawEvent } from '../../player/player.events';
import type { LocationCard } from '../entities/location.entity';
import { GAME_PHASES } from '../../game/game.enums';
import type { Battlefield } from '../../board/battlefield';
import type { BoardSpace } from '../../board/board-space.entity';

export type CardPosition = {
  card: AnyCard;
  location: CardLocation;
  // whether the card is still at this exact place: its index in the hand or a deck, its pile, its board slot
  isStillThere: () => boolean;
};

export type CardManagerComponentOptions = {
  maxHandSize: number;
  shouldShuffleDeck: boolean;
  deck: PlayerOptions['deck']['cards'];
};

export class CardManagerComponent {
  private game: Game;

  readonly mainDeck: Deck<AnyCard>;

  readonly locationDeck: Deck<LocationCard>;

  readonly hand: AnyCard[] = [];

  readonly discardPile = new Set<AnyCard>();

  readonly banishPile = new Set<AnyCard>();

  readonly reserve = new Set<AnyCard>();

  constructor(
    game: Game,
    private player: Player,
    private options: CardManagerComponentOptions
  ) {
    this.game = game;
    this.mainDeck = new Deck(this.game, player);
    this.locationDeck = new Deck(this.game, player);
  }

  private async buildCards<T extends AnyCard>(cards: PlayerOptions['deck']['cards']) {
    return await Promise.all(
      cards.map(
        card =>
          this.game.cardSystem.addCard(
            this.player,
            card.blueprintId,
            card.isFoil,
            card.foilEffectId
          ) as Promise<T>
      )
    );
  }

  async init() {
    const cards = await this.buildCards<AnyCard>(this.options.deck);
    this.mainDeck.populate(cards.filter(c => c.kind !== CARD_KINDS.LOCATION));
    this.locationDeck.populate(
      cards.filter(c => c.kind === CARD_KINDS.LOCATION) as LocationCard[]
    );

    if (this.options.shouldShuffleDeck) {
      this.mainDeck.shuffle();
      this.locationDeck.shuffle();
    }

    this.hand.push(...this.mainDeck.draw(this.game.config.INITIAL_HAND_SIZE));

    await this.game.on(GAME_EVENTS.BEFORE_CHANGE_PHASE, async event => {
      // after the draw, before mana is set from the hand
      if (event.data.from === GAME_PHASES.DRAW && event.data.to === GAME_PHASES.MAIN) {
        // copied: moving a card out of the reserve mutates it
        for (const card of [...this.reserve]) {
          if (this.isHandFull) {
            await card.sendToBanishPile();
          } else {
            await card.addToHand();
          }
        }
      }
    });
  }

  get isHandFull() {
    return this.hand.length >= this.options.maxHandSize;
  }

  /**
   * the room left in the hand, once a card about to be played has left it
   */
  getRoomInHand(playedCard?: AnyCard) {
    const cards = this.hand.filter(card => !playedCard || !card.equals(playedCard));
    return Math.max(0, this.options.maxHandSize - cards.length);
  }

  get remainingCardsInMainDeck() {
    return this.mainDeck.remaining;
  }

  get mainDeckSize() {
    return this.mainDeck.size;
  }

  findCard(id: string): {
    card: AnyCard;
    location: CardLocation;
  } | null {
    const position = this.locateCard(id);
    return position && { card: position.card, location: position.location };
  }

  /**
   * where a card is in the zones of this player, searched in every zone, with a check of that one place
   * the check tells whether the card is still there without searching again: cards also move without any event
   */
  locateCard(id: string): CardPosition | null {
    const inList = (location: CardLocation, getCards: () => readonly AnyCard[]) => {
      const index = getCards().findIndex(card => card.id === id);
      if (index === -1) return null;
      return {
        card: getCards()[index],
        location,
        isStillThere: () => getCards()[index]?.id === id
      };
    };
    const inSet = (location: CardLocation, cards: ReadonlySet<AnyCard>) => {
      for (const card of cards) {
        if (card.id === id)
          return { card, location, isStillThere: () => cards.has(card) };
      }
      return null;
    };
    const inSlot = (location: CardLocation, getCard: () => AnyCard | null) => {
      const card = getCard();
      if (card?.id !== id) return null;
      return { card, location, isStillThere: () => getCard()?.id === id };
    };
    const inBattlefield = (location: CardLocation, battlefield: Battlefield) =>
      inSlot(location, () => battlefield.locationCard) ??
      inSlot(location, () => battlefield.secretCard) ??
      inSpaces(location, battlefield.spaces);
    const inSpaces = (location: CardLocation, spaces: readonly BoardSpace[]) => {
      for (const space of spaces) {
        const position = inSlot(location, () => space.card);
        if (position) return position;
      }
      return null;
    };
    const { boardSide } = this.player;

    return (
      inList(CARD_LOCATIONS.HAND, () => this.hand) ??
      inList(CARD_LOCATIONS.MAIN_DECK, () => this.mainDeck.cards) ??
      inSet(CARD_LOCATIONS.DISCARD_PILE, this.discardPile) ??
      inSet(CARD_LOCATIONS.BANISH_PILE, this.banishPile) ??
      inSpaces(CARD_LOCATIONS.BASE, boardSide.base) ??
      inBattlefield(CARD_LOCATIONS.LEFT_BATTLEFIELD, boardSide.leftBattlefield) ??
      inBattlefield(CARD_LOCATIONS.RIGHT_BATTLEFIELD, boardSide.rightBattlefield) ??
      inList(CARD_LOCATIONS.LOCATION_DECK, () => this.locationDeck.cards) ??
      inSet(CARD_LOCATIONS.RESERVE, this.reserve)
    );
  }

  getCardInHandAt(index: number) {
    return [...this.hand][index];
  }

  getCardInHandById(id: string) {
    return this.hand.find(card => card.id === id);
  }

  async drawWithFilter(amount: number, filter: (card: AnyCard) => boolean) {
    if (this.isHandFull) return [];

    const amountToDraw = Math.min(
      amount,
      this.mainDeck.remaining,
      this.options.maxHandSize - this.hand.length
    );

    if (amountToDraw <= 0) return [];
    await this.game.emit(
      GAME_EVENTS.PLAYER_BEFORE_DRAW,
      new PlayerDrawEvent({
        player: this.player,
        amount: amountToDraw
      })
    );
    const candidates = this.mainDeck.cards.filter(filter);
    const cards = candidates.slice(0, amountToDraw);

    // addToHand takes the card out of the deck itself, so that its location change is from the main deck
    for (const card of cards) {
      await card.addToHand();
    }

    await this.game.emit(
      GAME_EVENTS.PLAYER_AFTER_DRAW,
      new PlayerDrawEvent({
        player: this.player,
        amount: amountToDraw
      })
    );

    return cards;
  }

  async draw(amount: number) {
    if (this.isHandFull) return [];

    const amountToDraw = Math.min(
      amount,
      this.mainDeck.remaining,
      this.options.maxHandSize - this.hand.length
    );

    if (amountToDraw <= 0) return [];
    await this.game.emit(
      GAME_EVENTS.PLAYER_BEFORE_DRAW,
      new PlayerDrawEvent({
        player: this.player,
        amount: amountToDraw
      })
    );
    // addToHand takes the card out of the deck itself, so that its location change is from the main deck
    const cards = this.mainDeck.peek(amountToDraw);

    for (const card of cards) {
      await card.addToHand();
    }

    await this.game.emit(
      GAME_EVENTS.PLAYER_AFTER_DRAW,
      new PlayerDrawEvent({
        player: this.player,
        amount: amountToDraw
      })
    );

    return cards;
  }

  async drawIntoReserve(amount: number) {
    const cards: AnyCard[] = [];
    // one at a time: an effect triggered by a reserved card can change the top of the deck
    for (let i = 0; i < amount; i++) {
      const [card] = this.mainDeck.peek(Math.min(1, this.mainDeck.remaining));
      if (!card) break;
      // addToReserve takes the card out of the deck itself, so that its location change is from the main deck
      await card.addToReserve();
      cards.push(card);
    }
    return cards;
  }

  removeFromHand(card: AnyCard) {
    const index = this.hand.findIndex(handCard => handCard.equals(card));
    if (index === -1) return;
    this.hand.splice(index, 1);
  }

  discard(card: AnyCard) {
    this.removeFromHand(card);
    this.sendToDiscardPile(card);
  }

  async mill(amount: number) {
    const cards = this.mainDeck.peek(Math.min(amount, this.mainDeck.remaining));
    // sendToDiscardPile takes the card out of the deck itself, so that its location change is from the main deck
    for (const card of cards) {
      await card.sendToDiscardPile();
    }
    return cards;
  }

  sendToDiscardPile(card: AnyCard) {
    this.discardPile.add(card);
  }

  removeFromDiscardPile(card: AnyCard) {
    this.discardPile.delete(card);
  }

  sendToBanishPile(card: AnyCard) {
    this.banishPile.add(card);
  }

  removeFromBanishPile(card: AnyCard) {
    this.banishPile.delete(card);
  }

  replaceCardAt(index: number) {
    const card = this.getCardInHandAt(index);
    if (!card) return card;

    const replacement = this.mainDeck.replace(card);
    this.hand[index] = replacement;

    return replacement;
  }

  addToHand(card: AnyCard, index?: number) {
    if (this.isHandFull) return;
    if (isDefined(index)) {
      this.hand.splice(index, 0, card);
      return;
    }
    this.hand.push(card);
  }

  sendToReserve(card: AnyCard) {
    this.reserve.add(card);
  }

  removeFromReserve(card: AnyCard) {
    this.reserve.delete(card);
  }
}
