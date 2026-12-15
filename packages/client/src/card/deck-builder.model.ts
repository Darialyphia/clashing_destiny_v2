import type { CardId } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { getDeckCardFoilEffectId } from '@game/engine/src/card/foil-effects';
import type {
  DeckValidator,
  ValidatableCard,
  ValidatableDeck
} from '@game/engine/src/card/validators/deck.validator';
import {
  cardShortIds,
  cardIdByShortId
} from '@game/engine/src/generated/cards';
import { nanoid } from 'nanoid';

export type DeckBuilderCardPool = Array<CardBlueprint>;

export type DeckBuilderCardMeta = {
  cardId: CardId;
  isFoil: boolean;
  /** replaces the foil effect of the deck for this card */
  foilEffectId?: string | null;
};

export type DeckBuilderDeck = ValidatableDeck<DeckBuilderCardMeta> & {
  /** the foil effect of every foil card of the deck, the default one if there is none */
  foilEffectId?: string | null;
  /** the blueprint whose sprite is shown on the deck, its most expensive minion if there is none */
  coverBlueprintId?: string | null;
  /** the skin of every card of the deck, and of the deck itself, the default one if there is none */
  cardSkinId?: string | null;
};
export class DeckBuilderViewModel {
  /**
   * Decode a deck code string into deck data
   * Format: base64(name~copies:card.card|copies:card~copies:card.card)
   */
  static decodeDeckCode(deckCode: string): {
    name: string;
    cards: Array<{ blueprintId: string; copies: number }>;
  } {
    try {
      const decoded = atob(deckCode);
      const [name, mainEncoded] = decoded.split('~');

      const decodeDeckList = (encoded: string) => {
        if (!encoded) return [];

        const cards: Array<{ blueprintId: string; copies: number }> = [];
        const groups = encoded.split('|');

        for (const group of groups) {
          const [copiesStr, cardsStr] = group.split(':');
          const copies = parseInt(copiesStr, 10);
          const shortIds = cardsStr.split('.').map(id => parseInt(id, 10));

          for (const shortId of shortIds) {
            const blueprintId = cardIdByShortId[shortId];
            if (blueprintId) {
              cards.push({ blueprintId, copies });
            }
          }
        }

        return cards;
      };

      return {
        name: name || 'Imported Deck',
        cards: decodeDeckList(mainEncoded)
      };
    } catch (error) {
      console.error('Failed to decode deck code:', error);
      throw new Error('Invalid deck code format');
    }
  }

  private _deck: DeckBuilderDeck = {
    id: nanoid(4),
    name: 'New Deck',
    factionId: null,
    cards: [],
    isEqual: (first, second) => first.meta.cardId === second.meta.cardId
  };

  constructor(
    private cardPool: DeckBuilderCardPool,
    private _validator: DeckValidator<DeckBuilderCardMeta>
  ) {
    this.cardPool = cardPool;
  }

  updateCardPool(cardPool: DeckBuilderCardPool) {
    this.cardPool = cardPool;
  }

  hasCard(blueprintId: string) {
    return this._deck.cards.some(card => card.blueprintId === blueprintId);
  }

  addCard(card: { blueprintId: string; meta: DeckBuilderCardMeta }) {
    const blueprint = this.cardPool.find(c => c.id === card.blueprintId);
    if (!blueprint) {
      throw new Error(
        `Card with ID ${card.blueprintId} not found in card pool.`
      );
    }

    const existing = this._deck.cards.find(
      c => c.meta.cardId === card.meta.cardId
    );
    if (existing) {
      existing.copies++;
    } else {
      this._deck.cards.push({
        blueprintId: card.blueprintId,
        copies: 1,
        meta: card.meta
      });
    }
  }

  removeCard(cardId: string) {
    const found = this._deck.cards.find(card => card.meta.cardId === cardId);
    if (found) {
      found.copies--;
      if (found.copies <= 0) {
        this._deck.cards = this._deck.cards.filter(
          card => card.meta.cardId !== cardId
        );
      }
    }
  }

  getCardByBlueprintId(blueprintId: string) {
    return this._deck.cards.find(card => card.blueprintId === blueprintId);
  }

  getCardById(cardId: string) {
    return this._deck.cards.find(card => card.meta.cardId === cardId);
  }

  setFoilEffect(effectId: string | null) {
    this._deck.foilEffectId = effectId;
  }

  /** null: the deck shows its most expensive minion */
  setCover(blueprintId: string | null) {
    this._deck.coverBlueprintId = blueprintId;
  }

  /** null: the cards of the deck have the default skin */
  setCardSkin(skinId: string | null) {
    this._deck.cardSkinId = skinId;
  }

  /** null: the card uses the foil effect of the deck */
  setCardFoilEffect(cardId: string, effectId: string | null) {
    const card = this.getCardById(cardId);
    if (card) card.meta.foilEffectId = effectId;
  }

  /** The foil effect a card has in the deck, or would have if it was added to it. */
  getCardFoilEffectId(cardId: string) {
    return getDeckCardFoilEffectId(
      this._deck,
      this.getCardById(cardId)?.meta ?? {}
    );
  }

  get validator() {
    return this._validator;
  }

  get deck() {
    return this._deck;
  }

  get factionId() {
    return this._deck.factionId;
  }

  get size() {
    return this._deck.cards.reduce((acc, card) => acc + card.copies, 0);
  }

  get mainDeckCards() {
    return this._deck.cards
      .map(card => {
        const blueprint = this.cardPool.find(c => c.id === card.blueprintId)!;

        return {
          ...card,
          blueprint,
          copies: card.copies
        };
      })
      .sort((a, b) => {
        if (
          'manaCost' in a.blueprint &&
          'manaCost' in b.blueprint &&
          a.blueprint.manaCost === b.blueprint.manaCost
        ) {
          return a.blueprint.name.localeCompare(b.blueprint.name);
        }
        if (
          a.blueprint.kind !== CARD_KINDS.LOCATION &&
          b.blueprint.kind === CARD_KINDS.LOCATION
        ) {
          return -1;
        }
        if (
          a.blueprint.kind === CARD_KINDS.LOCATION &&
          b.blueprint.kind !== CARD_KINDS.LOCATION
        ) {
          return 1;
        }
        // @ts-expect-error
        return a.blueprint.manaCost - b.blueprint.manaCost;
      });
  }

  get deckCode() {
    // Optimized deck code format:
    // Group cards by copy count for better compression
    // Format: name|{copies}:{card,card}|{copies}:{card}|...

    const encodeDeckList = (cards: typeof this._deck.cards) => {
      // Group by copy count
      const grouped = new Map<number, number[]>();
      for (const card of cards) {
        const shortId = cardShortIds[card.blueprintId];
        const existing = grouped.get(card.copies) || [];
        existing.push(shortId);
        grouped.set(card.copies, existing);
      }

      // Format: copies:card,card,card
      return Array.from(grouped.entries())
        .map(([copies, cardIds]) => `${copies}:${cardIds.join('.')}`)
        .join('|');
    };

    const mainEncoded = encodeDeckList(this._deck.cards);

    const deckString = `${this._deck.name}~${mainEncoded}`;

    return btoa(deckString);
  }

  get mainDeckSize() {
    return this._deck.cards.reduce((acc, card) => acc + card.copies, 0);
  }

  get cards() {
    return [...this._deck.cards].map(card => {
      const blueprint = this.cardPool.find(c => c.id === card.blueprintId)!;

      return {
        ...card,
        blueprint
      };
    });
  }

  getErrors() {
    return this._validator.validate(this._deck);
  }

  loadDeck(deck: DeckBuilderDeck) {
    this._deck = deck;
  }

  canAdd(card: ValidatableCard<DeckBuilderCardMeta>) {
    return this._validator.canAdd(card, this._deck);
  }

  reset() {
    this._deck = {
      id: nanoid(4),
      name: 'New Deck',
      factionId: null,
      isEqual: (first, second) => first.meta.cardId === second.meta.cardId,
      cards: []
    };
  }
}
