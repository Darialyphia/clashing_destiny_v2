import type { Rarity } from '@game/engine/src/card/card.enums';
import { rarityRank } from './packRarity';

/** The rarity a card reveals as, one step of the reveal ladder: tokens and basics reveal as commons. */
export type RevealRarity = 'common' | 'rare' | 'epic' | 'legendary';

const REVEAL_RARITIES: RevealRarity[] = ['common', 'rare', 'epic', 'legendary'];

export const revealRarity = (rarity: Rarity): RevealRarity =>
  REVEAL_RARITIES[rarityRank(rarity)];

/** Whether a reroll turned a card of rarity `from` into a rarer one. */
export const isRarityUpgrade = (from: Rarity | undefined, to: Rarity) =>
  !!from && rarityRank(from) < rarityRank(to);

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

const TIMINGS: Record<RevealRarity, RevealTiming> = {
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
  const timing = TIMINGS[revealRarity(rarity)];
  return reducedMotion ? { ...timing, anticipationMs: 0 } : timing;
};
