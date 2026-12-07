import type { Rarity } from '@game/engine/src/card/card.enums';
import { rarityRank } from './packRarity';

/** One step of the reveal ladder, from common (0) to legendary (3). */
export type RevealTier = 'common' | 'rare' | 'epic' | 'legendary';

const TIERS: RevealTier[] = ['common', 'rare', 'epic', 'legendary'];

export const revealTier = (rarity: Rarity): RevealTier =>
  TIERS[rarityRank(rarity)];

/** What a flip reveals: the scene and the card play the ladder from it. */
export type CardReveal = {
  rarity: Rarity;
  isFoil: boolean;
  /** The rarity of the card a reroll replaced, when the reroll upgraded it. */
  upgradedFrom?: Rarity;
};

/**
 * - anticipationMs: the beat before the flip, while the card trembles (epic) or rises
 *   towards the camera as time slows (legendary)
 * - lingerMs: how long the reveal plays out after the flip, before the cards may settle into the grid
 */
type RevealTiming = { anticipationMs: number; lingerMs: number };

const TIMINGS: Record<RevealTier, RevealTiming> = {
  common: { anticipationMs: 0, lingerMs: 1500 },
  rare: { anticipationMs: 0, lingerMs: 1500 },
  epic: { anticipationMs: 550, lingerMs: 1800 },
  legendary: { anticipationMs: 1300, lingerMs: 2800 }
};

/** With reduced motion nothing trembles nor rises: every card flips at once. */
export const revealTiming = (
  rarity: Rarity,
  { reducedMotion = false }: { reducedMotion?: boolean } = {}
): RevealTiming => {
  const timing = TIMINGS[revealTier(rarity)];
  return reducedMotion ? { ...timing, anticipationMs: 0 } : timing;
};
