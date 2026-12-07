import type { Rarity } from '../card.enums';

export type BoosterPackOptions = {
  packSize: number;
  foilChance: number;
  blueprintWeightModifier: (blueprintId: string) => number;
  rarityWeightModifier: (rarity: Rarity) => number;
};
export type BoosterPackContents = Array<{ blueprintId: string; isFoil: boolean }>;

/** The rarities a booster pack card can have, and so the only ones a reroll involves. */
export type RerollableRarity = Exclude<Rarity, 'basic' | 'token'>;

/**
 * For each rarity a card can be rerolled from, the weight of each rarity it can land on.
 */
export type RerollRates = Partial<
  Record<RerollableRarity, Partial<Record<RerollableRarity, number>>>
>;

/** The chance of each rarity, in percent. A rarity it can't land on is left out. */
export type RarityPercentages = Partial<Record<RerollableRarity, number>>;

/** The published rates of a Booster Pack type, in percent. */
export type BoosterPackRates = {
  /** the Pull Rates, per slot type */
  pullRates: { standard: RarityPercentages; guaranteedRare: RarityPercentages };
  /** the Reroll Rates, per rarity of the card being rerolled */
  rerollRates: Record<RerollableRarity, RarityPercentages>;
};

export type RerollOptions = Pick<BoosterPackOptions, 'foilChance' | 'blueprintWeightModifier'> & {
  rerollRates: RerollRates;
};

export type RerolledCard = { blueprintId: string; isFoil: boolean; rarity: RerollableRarity };

export type RerollResult = { from: RerolledCard; to: RerolledCard };

export type BoosterPack = {
  getContents: (options: BoosterPackOptions) => BoosterPackContents;
  reroll: (contents: BoosterPackContents, slot: number, options: RerollOptions) => RerollResult;
};
