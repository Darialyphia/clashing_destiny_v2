import { useSessionStorage } from '@vueuse/core';
import {
  CARD_KINDS,
  RARITIES,
  type CardKind,
  type Rarity
} from '@game/engine/src/card/card.enums';
import {
  FACTION_IDS,
  FACTIONS,
  isEligibleForDeckFaction,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { isDefined } from '@game/shared';
import { matchesCardSearch } from '@/card/card-search';
import { COLLECTABLE_CARDS, type PoolCard } from './card-pool';

/** the last mana cost stands for all the higher ones */
export const TOP_COST = 6;
export const COSTS = Array.from({ length: TOP_COST + 1 }, (_, cost) => cost);
export const KINDS = Object.values(CARD_KINDS);
export const CARD_RARITIES = Object.values(RARITIES).filter(rarity =>
  COLLECTABLE_CARDS.some(card => card.rarity === rarity)
);
export const FILTER_FACTIONS = Object.values(FACTIONS).filter(faction => {
  return COLLECTABLE_CARDS.some(card => card.factionId === faction.id);
});
export const SUPPLIES = [
  ...new Set(COLLECTABLE_CARDS.map(card => card.manaSupply))
]
  .filter(isDefined)
  .sort((a, b) => a - b);

const NO_FILTERS = {
  factionIds: [] as FactionId[],
  kinds: [] as CardKind[],
  rarities: [] as Rarity[],
  costs: [] as number[],
  supplies: [] as number[],
  isNew: false,
  isMissing: false,
  isFoil: false,
  /** the deck they were set for */
  deckId: null as string | null
};
type Filters = typeof NO_FILTERS;
/** a filter that is on or off */
export type FilterToggle = {
  id: 'isNew' | 'isMissing' | 'isFoil';
  label: string;
};
type Group = 'factionIds' | 'kinds' | 'rarities' | 'costs' | 'supplies';

/**
 * Which cards are shown. Picks of the same kind add up, different kinds narrow each other down.
 * Kept until the tab is closed: they are still there after a visit to the shop.
 */
export const useCardFilters = () => {
  const picked = useSessionStorage<Filters>(
    'collection-filters',
    { ...NO_FILTERS },
    { mergeDefaults: true }
  );
  const search = ref('');

  const isPicked = <G extends Group>(group: G, value: Filters[G][number]) =>
    (picked.value[group] as unknown[]).includes(value);
  const toggle = <G extends Group>(group: G, value: Filters[G][number]) => {
    const values = picked.value[group] as unknown[];
    picked.value = {
      ...picked.value,
      [group]: values.includes(value)
        ? values.filter(other => other !== value)
        : [...values, value]
    };
  };

  // the factions are always in sight: they don't count as details
  const detailCount = computed(
    () =>
      picked.value.kinds.length +
      picked.value.rarities.length +
      picked.value.costs.length +
      picked.value.supplies.length
  );
  const clearDetails = () => {
    picked.value = {
      ...picked.value,
      kinds: [],
      rarities: [],
      costs: [],
      supplies: []
    };
  };
  const showLocations = () => {
    clearDetails();
    picked.value.kinds = [CARD_KINDS.LOCATION];
    search.value = '';
  };
  const showNew = () => {
    picked.value = { ...NO_FILTERS, isNew: true };
  };
  /** the cards a deck can use without a penalty come first */
  const startForDeck = (deckId: string | null, factionId: FactionId | null) => {
    if (picked.value.deckId === deckId) return;
    picked.value = {
      ...NO_FILTERS,
      isFoil: picked.value.isFoil,
      deckId,
      factionIds: factionId ? [factionId, FACTION_IDS.NEUTRAL] : []
    };
    search.value = '';
  };

  const accepts = <T>(values: T[], value: T | undefined) =>
    !values.length || (value !== undefined && values.includes(value));
  /** `deckFactionId`: the deck the cards are looked at for, off-faction cards have less supply in it */
  const matches = (card: PoolCard, deckFactionId?: FactionId | null) => {
    const { factionIds, kinds, rarities, costs, supplies } = picked.value;
    const isOffFaction =
      !!deckFactionId && !isEligibleForDeckFaction(card, deckFactionId);
    const cost =
      card.manaCost === undefined
        ? undefined
        : Math.min(TOP_COST, card.manaCost);
    const supply =
      card.manaSupply === undefined
        ? undefined
        : Math.max(0, card.manaSupply - (isOffFaction ? 1 : 0));
    const query = search.value.trim();
    return (
      accepts(kinds, card.kind) &&
      accepts(rarities, card.rarity) &&
      accepts(costs, cost) &&
      accepts(supplies, supply) &&
      // a location has no faction: it shows up with a faction when locations are asked for
      (card.factionId
        ? accepts(factionIds, card.factionId)
        : !factionIds.length || kinds.includes(card.kind)) &&
      (!query || matchesCardSearch(card, query))
    );
  };

  return {
    picked,
    search,
    isPicked,
    toggle,
    detailCount,
    clearDetails,
    showLocations,
    showNew,
    startForDeck,
    matches
  };
};
export type CardFilters = ReturnType<typeof useCardFilters>;
