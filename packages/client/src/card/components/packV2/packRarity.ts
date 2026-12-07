import { RARITIES, type Rarity } from '@game/engine/src/card/card.enums';

const RARITY_RANK: Record<Rarity, number> = {
  [RARITIES.TOKEN]: 0,
  [RARITIES.BASIC]: 0,
  [RARITIES.COMMON]: 0,
  [RARITIES.RARE]: 1,
  [RARITIES.EPIC]: 2,
  [RARITIES.LEGENDARY]: 3
};

/** 0 for common (and below) up to 3 for legendary. */
export const rarityRank = (rarity: Rarity) => RARITY_RANK[rarity];

export const bestRarity = (rarities: Rarity[]): Rarity =>
  rarities.reduce((best, rarity) =>
    rarityRank(rarity) > rarityRank(best) ? rarity : best
  );

const COMMON_BUILD_UP_MS = 2500;
const LEGENDARY_BUILD_UP_MS = 4000;
const REDUCED_MOTION_BUILD_UP_MS = 1000;

/** How long the pack charges on the altar before it tears, given the best rarity it holds. */
export const buildUpDuration = (
  best: Rarity,
  { reducedMotion = false }: { reducedMotion?: boolean } = {}
) => {
  if (reducedMotion) return REDUCED_MOTION_BUILD_UP_MS;
  const step =
    (LEGENDARY_BUILD_UP_MS - COMMON_BUILD_UP_MS) /
    rarityRank(RARITIES.LEGENDARY);
  return COMMON_BUILD_UP_MS + step * rarityRank(best);
};
