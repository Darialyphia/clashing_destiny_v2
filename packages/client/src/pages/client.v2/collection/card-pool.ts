import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { RARITIES } from '@game/engine/src/card/card.enums';
import {
  FACTION_ORDER,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { CARD_SET_DICTIONARY } from '@game/engine/src/card/sets';
import { MAX_DECK_COPIES_PER_KIND } from '@game/engine/src/card/validators/standard.validator';

/** A card with the fields only some kinds have: a location has no faction, for example. */
export type PoolCard = CardBlueprint & {
  factionId?: FactionId | null;
  manaCost?: number;
  manaSupply?: number;
};

const NO_FACTION = 99;
const factionRank = (card: PoolCard) =>
  card.factionId ? FACTION_ORDER[card.factionId] : NO_FACTION;

/** Every card there is, in the order the collection shows them. */
export const ALL_CARDS = Object.values(CARD_SET_DICTIONARY)
  .flatMap(set => set.cards as PoolCard[])
  .sort(
    (a, b) =>
      factionRank(a) - factionRank(b) ||
      (a.manaCost ?? 0) - (b.manaCost ?? 0) ||
      a.name.localeCompare(b.name)
  );
/** the ones a player can get */
export const COLLECTABLE_CARDS = ALL_CARDS.filter(card => card.collectable);

/** the copies of a card a deck can have, foil and regular together */
export const maxCopies = (card: CardBlueprint) =>
  MAX_DECK_COPIES_PER_KIND[card.kind];

const COMMON_COLORS = ['#ffffff', '#cfd3ea', '#9fb0e8'];
/** how grand the reveal of a card is, and the colours of its sparks */
export const REVEALS: Record<string, { rank: number; colors: string[] }> = {
  [RARITIES.BASIC]: { rank: 1, colors: COMMON_COLORS },
  [RARITIES.COMMON]: { rank: 1, colors: COMMON_COLORS },
  [RARITIES.RARE]: { rank: 2, colors: ['#ffffff', '#6fb8ff', '#2a6fd6'] },
  [RARITIES.EPIC]: { rank: 3, colors: ['#ffffff', '#d58bff', '#8a3df0'] },
  [RARITIES.LEGENDARY]: { rank: 4, colors: ['#ffffff', '#ffd36b', '#ff9d3c'] }
};
