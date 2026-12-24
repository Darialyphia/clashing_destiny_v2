import { keyBy } from 'lodash-es';
import type { CardId } from '@game/api';
import {
  CRAFTING_COST_PER_RARITY,
  DECRAFTING_REWARD_PER_RARITY,
  FOIL_CRAFTING_COST_MULTIPLIER,
  FOIL_DECRAFTING_REWARD_MULTIPLIER,
  FOIL_UPGRADE_COST_PER_RARITY,
  MIN_COPIES_OWNED_TO_ALLOW_FOIL_UPGRADE
} from '@game/api/src/convex/card/card.constants';
import { premadeDecks } from '@game/api/src/convex/deck/premadeDecks';
import { defaultConfig } from '@game/engine/src/config';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS, RARITIES } from '@game/engine/src/card/card.enums';
import type { CardSkinId } from '@game/engine/src/card/card-skins';
import type { FoilEffectId } from '@game/engine/src/card/foil-effects';
import {
  FACTION_IDS,
  FACTION_ORDER,
  FACTIONS,
  type DeckFactionId,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import {
  MAX_DECK_COPIES_PER_KIND,
  StandardDeckValidator
} from '@game/engine/src/card/validators/standard.validator';
import { sprites } from '@/assets';
import {
  DeckBuilderViewModel,
  type DeckBuilderCardMeta,
  type DeckBuilderDeck
} from '@/card/deck-builder.model';
import { getDeckCover } from '@/card/deck-cover';

// What the made-up player owns and builds. The rules and the prices are the ones of the game.

export type PoolCard = CardBlueprint & {
  factionId?: FactionId | null;
  manaCost?: number;
};

const factionRank = (card: PoolCard) =>
  card.factionId ? FACTION_ORDER[card.factionId] : 9;
export const POOL = (Object.values(CARDS_DICTIONARY) as PoolCard[])
  .filter(card => card.collectable)
  .sort(
    (a, b) =>
      factionRank(a) - factionRank(b) ||
      (a.manaCost ?? 0) - (b.manaCost ?? 0) ||
      a.name.localeCompare(b.name)
  );
const poolById = keyBy(POOL, 'id');

export const MAIN_DECK_SIZE = defaultConfig.MAX_MAIN_DECK_SIZE;
export const LOCATION_COUNT = defaultConfig.MAX_LOCATION_CARDS;
export const maxCopies = (card: CardBlueprint) =>
  MAX_DECK_COPIES_PER_KIND[card.kind];

/** the name PixelSprite knows a minion by, null for the other cards */
export const minionSprite = (card: CardBlueprint) => {
  const name = card.art.default.sprite?.replace('minions/', '');
  return card.kind === CARD_KINDS.MINION && sprites[`cards/minions/${name}`]
    ? name
    : null;
};

export const RARITY_COLORS: Record<string, string[]> = {
  [RARITIES.COMMON]: ['#ffffff', '#cfd3ea', '#9fb0e8'],
  [RARITIES.RARE]: ['#ffffff', '#6fb8ff', '#2a6fd6'],
  [RARITIES.EPIC]: ['#ffffff', '#d58bff', '#8a3df0'],
  [RARITIES.LEGENDARY]: ['#ffffff', '#ffd36b', '#ff9d3c']
};

// --- crafting
export const craftCost = (card: CardBlueprint, isFoil: boolean) =>
  CRAFTING_COST_PER_RARITY[card.rarity] *
  (isFoil ? FOIL_CRAFTING_COST_MULTIPLIER : 1);
export const disenchantReward = (card: CardBlueprint, isFoil: boolean) =>
  DECRAFTING_REWARD_PER_RARITY[card.rarity] *
  (isFoil ? FOIL_DECRAFTING_REWARD_MULTIPLIER : 1);
export const foilUpgradeCost = (card: CardBlueprint) =>
  FOIL_UPGRADE_COST_PER_RARITY[card.rarity];

// --- decks
const FACTION_LOOKS: Record<
  DeckFactionId,
  { accent: string; champion: string }
> = {
  [FACTION_IDS.LYONAR]: { accent: '#ffd36b', champion: 'argeon-highmane' },
  [FACTION_IDS.SONGHAI]: { accent: '#ff6a55', champion: 'kaleos-xaan' },
  [FACTION_IDS.VETRUVIAN]: {
    accent: '#ffb547',
    champion: 'zirix-starstrider'
  },
  [FACTION_IDS.ABYSSIAN]: {
    accent: '#c06bff',
    champion: 'lilithe-blightchaser'
  },
  [FACTION_IDS.MAGMAR]: { accent: '#57e08a', champion: 'vaath-the-immortal' },
  [FACTION_IDS.VANAR]: { accent: '#7fd4ff', champion: 'argeon-highmane' }
};
export const DECK_FACTIONS = Object.values(FACTIONS).filter(
  (faction): faction is { id: DeckFactionId; name: string } =>
    faction.id !== FACTION_IDS.NEUTRAL &&
    POOL.some(card => card.factionId === faction.id)
);

/** a saved deck, with what the screens show of it */
export type Deck = {
  id: string;
  name: string;
  faction: string;
  accent: string;
  /** the card shown on the deck, and its sprite */
  coverId: string;
  champion: string;
  /** what keeps it from being played, null when it is ready */
  missing: string | null;
};

const cardId = (id: string, isFoil: boolean) =>
  (isFoil ? `${id}-foil` : id) as CardId;
const makeDeck = (
  id: string,
  name: string,
  factionId: DeckFactionId,
  cards: { blueprintId: string; copies: number; isFoil?: boolean }[] = []
): DeckBuilderDeck => ({
  id,
  name,
  factionId,
  coverBlueprintId: null,
  cardSkinId: null,
  foilEffectId: null,
  isEqual: (a, b) => a.meta.cardId === b.meta.cardId,
  cards: cards.map(({ blueprintId, copies, isFoil = false }) => ({
    blueprintId,
    copies,
    meta: { isFoil, cardId: cardId(blueprintId, isFoil) }
  }))
});

const DECK_NAMES: Record<string, string> = {
  LYONAR: 'Dawn Vigil',
  SONGHAI: 'Thousand Cuts',
  VETRUVIAN: 'Buried Suns',
  ABYSSIAN: 'Blightmarch'
};
const makeInitialDecks = () => {
  const starters = premadeDecks.map(({ id, factionId, mainDeck, ...deck }) => ({
    ...makeDeck(
      id,
      DECK_NAMES[factionId],
      factionId,
      // one foil to show off
      mainDeck.map(card => ({
        ...card,
        isFoil: card.blueprintId === deck.coverBlueprintId
      }))
    ),
    coverBlueprintId: deck.coverBlueprintId
  }));
  // left unfinished, for the player to complete
  const magmar = POOL.filter(card => card.factionId === FACTION_IDS.MAGMAR);
  const unfinished = makeDeck('magmar', 'Endless Hunger', FACTION_IDS.MAGMAR, [
    ...magmar
      .filter(card => card.rarity === RARITIES.COMMON)
      .slice(0, 12)
      .map(card => ({ blueprintId: card.id, copies: 2 })),
    { blueprintId: 'vaath-the-immortal', copies: 1 },
    ...POOL.filter(card => card.kind === CARD_KINDS.LOCATION)
      .slice(0, 3)
      .map(card => ({ blueprintId: card.id, copies: 1 }))
  ]);
  unfinished.coverBlueprintId = 'vaath-the-immortal';
  return [...starters, unfinished];
};

type Copies = { regular: number; foil: number };
/** the same collection on every load: the copies come from the card's id */
const makeInitialCopies = (decks: DeckBuilderDeck[]) => {
  const MOST_COPIES: Record<string, number> = {
    [RARITIES.COMMON]: 4,
    [RARITIES.RARE]: 3,
    [RARITIES.EPIC]: 2,
    [RARITIES.LEGENDARY]: 1
  };
  const copies: Record<string, Copies> = {};
  for (const card of POOL) {
    let hash = 7;
    for (const char of card.id) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
    copies[card.id] = {
      regular: hash % ((MOST_COPIES[card.rarity] ?? 1) + 1),
      foil: hash % 7 === 0 ? 1 : 0
    };
  }
  for (const { blueprintId, copies: count, meta } of decks.flatMap(
    deck => deck.cards
  )) {
    const version = meta.isFoil ? 'foil' : 'regular';
    copies[blueprintId][version] = Math.max(
      copies[blueprintId][version],
      count
    );
  }
  return copies;
};

export const createCollection = (wallet: { shards: number }) => {
  const validator = new StandardDeckValidator<DeckBuilderCardMeta>({
    cardPool: poolById
  });
  const savedDecks = ref(makeInitialDecks()) as Ref<DeckBuilderDeck[]>;

  const countCards = (deck: DeckBuilderDeck) => {
    const count = { main: 0, locations: 0 };
    for (const card of deck.cards) {
      const isLocation =
        poolById[card.blueprintId].kind === CARD_KINDS.LOCATION;
      count[isLocation ? 'locations' : 'main'] += card.copies;
    }
    return count;
  };
  const describeMissing = (deck: DeckBuilderDeck) => {
    if (validator.validate(deck).result === 'success') return null;
    const { main, locations } = countCards(deck);
    const cardsLeft = MAIN_DECK_SIZE - main;
    const locationsLeft = LOCATION_COUNT - locations;
    const parts = [
      cardsLeft > 0 && `${cardsLeft} more ${cardsLeft > 1 ? 'cards' : 'card'}`,
      locationsLeft > 0 &&
        `${locationsLeft} more ${locationsLeft > 1 ? 'locations' : 'location'}`
    ].filter(Boolean);
    return `Needs ${parts.join(' and ')}`;
  };

  const decks = computed<Deck[]>(() =>
    savedDecks.value.map(deck => {
      const factionId = deck.factionId as DeckFactionId;
      const { accent, champion } = FACTION_LOOKS[factionId];
      const cover = getDeckCover(
        deck.cards.map(card => ({ blueprint: poolById[card.blueprintId] })),
        deck.coverBlueprintId
      )?.blueprint;
      const sprite = cover && minionSprite(cover);
      return {
        id: deck.id,
        name: deck.name || 'Unnamed deck',
        faction: factionId.toLowerCase(),
        accent,
        coverId: sprite ? cover.id : champion,
        champion: sprite || champion,
        missing: describeMissing(deck)
      };
    })
  );

  // --- the collection
  const copies = reactive(makeInitialCopies(savedDecks.value));
  const ownedCopies = (card: CardBlueprint, isFoil: boolean) =>
    copies[card.id][isFoil ? 'foil' : 'regular'];

  /** the deck that needs the most copies of a card: they can't be disenchanted from under it */
  const deckUsing = (card: CardBlueprint, isFoil: boolean) => {
    const id = cardId(card.id, isFoil);
    let user = { name: '', copies: 0 };
    for (const deck of savedDecks.value) {
      const used = deck.cards.find(card => card.meta.cardId === id)?.copies;
      if (used && used > user.copies) user = { name: deck.name, copies: used };
    }
    return user;
  };
  const spareCopies = (card: CardBlueprint, isFoil: boolean) =>
    ownedCopies(card, isFoil) - deckUsing(card, isFoil).copies;

  const craft = (card: CardBlueprint, isFoil: boolean) => {
    const cost = craftCost(card, isFoil);
    if (wallet.shards < cost) return false;
    wallet.shards -= cost;
    copies[card.id][isFoil ? 'foil' : 'regular']++;
    return true;
  };
  const disenchant = (card: CardBlueprint, isFoil: boolean, count = 1) => {
    copies[card.id][isFoil ? 'foil' : 'regular'] -= count;
    wallet.shards += disenchantReward(card, isFoil) * count;
  };
  const canUpgradeToFoil = (card: CardBlueprint) =>
    copies[card.id].regular >= MIN_COPIES_OWNED_TO_ALLOW_FOIL_UPGRADE &&
    spareCopies(card, false) > 0;
  const upgradeToFoil = (card: CardBlueprint) => {
    const cost = foilUpgradeCost(card);
    if (wallet.shards < cost) return false;
    wallet.shards -= cost;
    copies[card.id].regular--;
    copies[card.id].foil++;
    return true;
  };

  // --- cosmetics: the default ones come with the game
  const skins = reactive(new Set<CardSkinId>(['default']));
  const foils = reactive(new Set<FoilEffectId>(['crystal']));

  // --- the deck being edited: the builder works on the saved deck itself, there is nothing to save
  const editedId = ref<string | null>(null);
  const isEditing = computed(() => editedId.value !== null);
  const builder = ref(
    new DeckBuilderViewModel(POOL, validator)
  ) as Ref<DeckBuilderViewModel>;
  const editedDeck = computed(
    () => decks.value.find(deck => deck.id === editedId.value) ?? null
  );
  const deckCount = computed(() => countCards(builder.value.deck));

  const editDeck = (id: string) => {
    builder.value.loadDeck(savedDecks.value.find(deck => deck.id === id)!);
    editedId.value = id;
  };
  const stopEditing = () => {
    editedId.value = null;
  };
  let nextDeckId = 1;
  const createDeck = (factionId: DeckFactionId) => {
    const id = `new-${nextDeckId++}`;
    savedDecks.value.push(
      makeDeck(id, `New ${FACTIONS[factionId].name} deck`, factionId)
    );
    editDeck(id);
  };
  const deleteDeck = (id: string) => {
    stopEditing();
    savedDecks.value = savedDecks.value.filter(deck => deck.id !== id);
  };

  const copiesInDeck = (card: CardBlueprint) =>
    builder.value.deck.cards
      .filter(({ blueprintId }) => blueprintId === card.id)
      .reduce((total, { copies }) => total + copies, 0);
  /** why a card can't go in the deck, null when it can */
  const refusal = (card: CardBlueprint, isFoil: boolean) => {
    const inDeck = copiesInDeck(card);
    if (inDeck >= maxCopies(card)) {
      return maxCopies(card) === 1
        ? 'A deck has 1 copy of a location at most'
        : `A deck has ${maxCopies(card)} copies of a card at most`;
    }
    const sameVersion =
      builder.value.getCardById(cardId(card.id, isFoil))?.copies ?? 0;
    if (ownedCopies(card, isFoil) <= sameVersion) {
      return `You don’t own another ${isFoil ? 'foil ' : ''}copy`;
    }
    const { main, locations } = deckCount.value;
    if (card.kind === CARD_KINDS.LOCATION) {
      return locations >= LOCATION_COUNT
        ? `The deck already has its ${LOCATION_COUNT} locations`
        : null;
    }
    return main >= MAIN_DECK_SIZE
      ? `The deck already has its ${MAIN_DECK_SIZE} cards`
      : null;
  };
  const addToDeck = (card: CardBlueprint, isFoil: boolean) =>
    builder.value.addCard({
      blueprintId: card.id,
      meta: { isFoil, cardId: cardId(card.id, isFoil) }
    });

  return {
    decks,
    copies,
    ownedCopies,
    deckUsing,
    spareCopies,
    craft,
    disenchant,
    canUpgradeToFoil,
    upgradeToFoil,
    skins,
    foils,
    builder,
    isEditing,
    editedDeck,
    deckCount,
    editDeck,
    stopEditing,
    createDeck,
    deleteDeck,
    copiesInDeck,
    refusal,
    addToDeck
  };
};
