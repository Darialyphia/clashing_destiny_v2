import type {
  BoosterPack,
  BoosterPackContents,
  BoosterPackOptions,
  BoosterPackRates,
  RarityPercentages,
  RerollableRarity,
  RerollOptions,
  RerollRates,
  RerollResult
} from './booster';
import { RARITIES, type Rarity } from '../card.enums';

const DROP_RATES: Record<string, Record<string, number>> = {
  standard: {
    [RARITIES.COMMON]: 80,
    [RARITIES.RARE]: 15,
    [RARITIES.EPIC]: 4,
    [RARITIES.LEGENDARY]: 1
  },
  guaranteedRare: {
    [RARITIES.COMMON]: 0,
    [RARITIES.RARE]: 80,
    [RARITIES.EPIC]: 15,
    [RARITIES.LEGENDARY]: 5
  }
};

const RARITY_RANK: Record<RerollableRarity, number> = {
  [RARITIES.COMMON]: 0,
  [RARITIES.RARE]: 1,
  [RARITIES.EPIC]: 2,
  [RARITIES.LEGENDARY]: 3
};

/**
 * The weights a card of `originalRarity` can be rerolled with: only the rarities at or above
 * it, so a reroll never downgrades a card. Shared by the reroll and its published rates.
 */
const eligibleRerollWeights = (
  originalRarity: RerollableRarity,
  rerollRates: RerollRates
): Record<string, number> => {
  const weights: Record<string, number> = {};
  for (const [rarity, weight] of Object.entries(rerollRates[originalRarity] ?? {})) {
    if (RARITY_RANK[rarity as RerollableRarity] >= RARITY_RANK[originalRarity]) {
      weights[rarity] = weight;
    }
  }
  return weights;
};

const totalOf = (weights: Record<string, number>) =>
  Object.values(weights).reduce((sum, weight) => sum + weight, 0);

/** Weights as percentages, leaving out the rarities that can't come up. */
const toPercentages = (weights: Record<string, number>): RarityPercentages => {
  const total = totalOf(weights);
  const percentages: RarityPercentages = {};
  for (const [rarity, weight] of Object.entries(weights)) {
    if (weight > 0) percentages[rarity as RerollableRarity] = (weight / total) * 100;
  }
  return percentages;
};

type BlueprintPoolEntry = {
  id: string;
  collectable: boolean;
  rarity: Rarity;
};
export class StandardBoosterPack implements BoosterPack {
  static dropRates = DROP_RATES;

  /**
   * The rates to publish for a pack type, from the very weights its packs and rerolls are
   * rolled with: the Pull Rates per slot type, and the Reroll Rates per original rarity.
   */
  static getRates({
    rerollRates,
    rarityWeightModifier
  }: Pick<BoosterPackOptions, 'rarityWeightModifier'> & {
    rerollRates: RerollRates;
  }): BoosterPackRates {
    // weighted as getContents weighs them
    const pullWeights = (rates: Record<string, number>) =>
      Object.fromEntries(
        Object.entries(rates).map(([rarity, weight]) => [
          rarity,
          weight * rarityWeightModifier(rarity as Rarity)
        ])
      );

    const rerollRatesFrom = (originalRarity: RerollableRarity): RarityPercentages => {
      const weights = eligibleRerollWeights(originalRarity, rerollRates);
      // as the reroll itself does: no usable weight keeps the original rarity
      return totalOf(weights) > 0 ? toPercentages(weights) : { [originalRarity]: 100 };
    };

    return {
      pullRates: {
        standard: toPercentages(pullWeights(StandardBoosterPack.dropRates.standard)),
        guaranteedRare: toPercentages(
          pullWeights(StandardBoosterPack.dropRates.guaranteedRare)
        )
      },
      rerollRates: {
        [RARITIES.COMMON]: rerollRatesFrom(RARITIES.COMMON),
        [RARITIES.RARE]: rerollRatesFrom(RARITIES.RARE),
        [RARITIES.EPIC]: rerollRatesFrom(RARITIES.EPIC),
        [RARITIES.LEGENDARY]: rerollRatesFrom(RARITIES.LEGENDARY)
      }
    };
  }

  private cardsByRarity: Map<Rarity, BlueprintPoolEntry[]> = new Map();

  constructor(
    private blueprintPool: BlueprintPoolEntry[],
    private random: () => number = Math.random
  ) {
    this.organizePool();
  }

  private organizePool() {
    Object.values(RARITIES).forEach(r => this.cardsByRarity.set(r, []));

    for (const card of this.blueprintPool) {
      if (!card.collectable) continue;
      if (card.rarity === RARITIES.BASIC || card.rarity === RARITIES.TOKEN) continue;

      const bucket = this.cardsByRarity.get(card.rarity);
      if (bucket) {
        bucket.push(card);
      }
    }
  }

  getContents(options: BoosterPackOptions) {
    const result: Array<{ blueprintId: string; isFoil: boolean }> = [];
    const pickedIds = new Set<string>();

    for (let i = 0; i < options.packSize; i++) {
      const isRareSlot = i === 0;
      const rates = isRareSlot
        ? StandardBoosterPack.dropRates.guaranteedRare
        : StandardBoosterPack.dropRates.standard;
      const rarity = this.rollRarity(rates, options.rarityWeightModifier);
      let card = this.pickCard(rarity, pickedIds, options.blueprintWeightModifier);

      if (!card) {
        card = this.pickFallbackCard(rarity);
      }

      if (card) {
        pickedIds.add(card.id);
        result.unshift({
          blueprintId: card.id,
          isFoil: this.random() < options.foilChance
        });
      }
    }

    return result;
  }

  reroll(
    contents: BoosterPackContents,
    slot: number,
    options: RerollOptions
  ): RerollResult {
    const original = contents[slot];
    const originalRarity = this.rarityOf(original.blueprintId);

    const rarity = this.rollRerollRarity(originalRarity, options);

    const packIds = new Set(contents.map(c => c.blueprintId));
    const card =
      this.pickCard(rarity, packIds, options.blueprintWeightModifier) ??
      this.pickCard(rarity, new Set([original.blueprintId]), options.blueprintWeightModifier);
    if (!card) throw new Error(`No ${rarity} card available to reroll ${original.blueprintId} into`);

    return {
      from: { ...original, rarity: originalRarity },
      to: {
        blueprintId: card.id,
        isFoil: original.isFoil || this.random() < options.foilChance,
        rarity
      }
    };
  }

  /**
   * Rolls the rarity a rerolled card lands on: never below the original, and the
   * original rarity itself when the rates give no weight to any eligible rarity.
   */
  private rollRerollRarity(
    originalRarity: RerollableRarity,
    options: RerollOptions
  ): RerollableRarity {
    const eligibleRates = eligibleRerollWeights(originalRarity, options.rerollRates);
    if (totalOf(eligibleRates) <= 0) return originalRarity;

    return this.rollRarity(eligibleRates, () => 1) as RerollableRarity;
  }

  private rarityOf(blueprintId: string): RerollableRarity {
    const entry = this.blueprintPool.find(c => c.id === blueprintId);
    if (!entry) throw new Error(`Unknown blueprint in booster pack: ${blueprintId}`);
    if (!(entry.rarity in RARITY_RANK)) {
      throw new Error(`Cannot reroll a ${entry.rarity} card: ${blueprintId}`);
    }
    return entry.rarity as RerollableRarity;
  }

  private rollRarity(
    rates: Record<string, number>,
    modifier: (rarity: Rarity) => number
  ): Rarity {
    let totalWeight = 0;
    const weightedRates: Record<string, number> = {};

    for (const [rarity, weight] of Object.entries(rates)) {
      const w = weight * modifier(rarity as Rarity);
      weightedRates[rarity] = w;
      totalWeight += w;
    }
    let random = this.random() * totalWeight;

    for (const [rarity, weight] of Object.entries(weightedRates)) {
      random -= weight;
      if (random < 0) {
        return rarity as Rarity;
      }
    }
    return RARITIES.COMMON;
  }

  private pickCard(
    rarity: Rarity,
    excludeIds: Set<string>,
    weightModifier: (id: string) => number
  ): BlueprintPoolEntry | null {
    const bucket = this.cardsByRarity.get(rarity) || [];
    const candidates = bucket.filter(c => !excludeIds.has(c.id));

    if (candidates.length === 0) return null;

    let totalWeight = 0;
    const weights = candidates.map(c => {
      const w = weightModifier(c.id);
      totalWeight += w;
      return w;
    });

    if (totalWeight <= 0) return null;

    let random = this.random() * totalWeight;
    for (let i = 0; i < candidates.length; i++) {
      random -= weights[i];
      if (random < 0) {
        return candidates[i];
      }
    }

    return candidates[candidates.length - 1];
  }

  private pickFallbackCard(rarity: Rarity): BlueprintPoolEntry | null {
    const bucket = this.cardsByRarity.get(rarity) || [];
    return bucket[Math.floor(this.random() * bucket.length)];
  }
}
