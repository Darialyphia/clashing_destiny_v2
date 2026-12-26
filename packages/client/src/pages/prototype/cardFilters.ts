import {
  CARD_KINDS,
  RARITIES,
  type CardKind,
  type Rarity
} from '@game/engine/src/card/card.enums';
import {
  isEligibleForDeckFaction,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { POOL, type PoolCard } from './prototypeCollection';

/** the last mana cost stands for all the higher ones */
export const TOP_COST = 6;
export const COSTS = Array.from({ length: TOP_COST + 1 }, (_, cost) => cost);
export const KINDS = Object.values(CARD_KINDS);
export const CARD_RARITIES = Object.values(RARITIES).filter(rarity =>
  POOL.some(card => card.rarity === rarity)
);
export const SUPPLIES = [...new Set(POOL.map(card => card.manaSupply))]
  .filter(supply => supply !== undefined)
  .sort();

/** picks of the same kind add up, different kinds narrow each other down */
export const createCardFilters = () => {
  const picked = reactive({
    factionIds: [] as FactionId[],
    kinds: [] as CardKind[],
    rarities: [] as Rarity[],
    costs: [] as number[],
    supplies: [] as number[]
  });
  type Group = keyof typeof picked;
  type Pick<G extends Group> = (typeof picked)[G][number];

  const isPicked = <G extends Group>(group: G, value: Pick<G>) =>
    (picked[group] as Pick<G>[]).includes(value);
  const toggle = <G extends Group>(group: G, value: Pick<G>) => {
    const values = picked[group] as Pick<G>[];
    picked[group] = (
      values.includes(value)
        ? values.filter(other => other !== value)
        : [...values, value]
    ) as (typeof picked)[G];
  };

  // the factions are always in sight: they don't count as details
  const detailCount = computed(
    () =>
      picked.kinds.length +
      picked.rarities.length +
      picked.costs.length +
      picked.supplies.length
  );
  const clearDetails = () => {
    Object.assign(picked, { kinds: [], rarities: [], costs: [], supplies: [] });
  };

  const accepts = <T>(values: T[], value: T | undefined) =>
    !values.length || (value !== undefined && values.includes(value));
  /** `deckFactionId`: the deck the cards are looked at for, off-faction cards have less supply in it */
  const matches = (card: PoolCard, deckFactionId?: FactionId | null) => {
    const cost =
      card.manaCost === undefined
        ? undefined
        : Math.min(TOP_COST, card.manaCost);
    const isOffFaction =
      !!deckFactionId && !isEligibleForDeckFaction(card, deckFactionId);
    const supply =
      card.manaSupply === undefined
        ? undefined
        : Math.max(0, card.manaSupply - (isOffFaction ? 1 : 0));
    return (
      accepts(picked.kinds, card.kind) &&
      accepts(picked.rarities, card.rarity) &&
      accepts(picked.costs, cost) &&
      accepts(picked.supplies, supply) &&
      // a location has no faction: it shows up with a faction when locations are asked for
      (card.factionId
        ? accepts(picked.factionIds, card.factionId)
        : !picked.factionIds.length || picked.kinds.includes(card.kind))
    );
  };

  return { picked, isPicked, toggle, detailCount, clearDetails, matches };
};
export type CardFilters = ReturnType<typeof createCardFilters>;
