import { describe, expect, it } from 'vitest';
import { StandardBoosterPack } from '../../src/card/booster/standard.booster-pack';
import { RARITIES, type Rarity } from '../../src/card/card.enums';

const card = (id: string, rarity: Rarity, collectable = true) => ({
  id,
  rarity,
  collectable
});

const pool = [
  ...Array.from({ length: 10 }, (_, i) => card(`common-${i}`, RARITIES.COMMON)),
  ...Array.from({ length: 3 }, (_, i) => card(`rare-${i}`, RARITIES.RARE)),
  card('epic-0', RARITIES.EPIC),
  card('legendary-0', RARITIES.LEGENDARY),
  card('basic-0', RARITIES.BASIC),
  card('token-0', RARITIES.TOKEN),
  card('uncollectable-0', RARITIES.COMMON, false)
];

const rarityOf = (id: string) => pool.find(c => c.id === id)!.rarity;

const options = {
  packSize: 8,
  foilChance: 0.05,
  blueprintWeightModifier: () => 1,
  rarityWeightModifier: () => 1
};

describe('StandardBoosterPack', () => {
  it('generates a full pack of distinct collectable cards with the guaranteed rare slot last', () => {
    const pack = new StandardBoosterPack(pool, () => 0.5);

    const contents = pack.getContents(options);

    expect(contents).toHaveLength(8);
    expect(new Set(contents.map(c => c.blueprintId)).size).toBe(8);
    expect(contents.slice(0, 7).map(c => rarityOf(c.blueprintId))).toEqual(
      Array(7).fill(RARITIES.COMMON)
    );
    expect(rarityOf(contents[7].blueprintId)).toBe(RARITIES.RARE);
    expect(contents.every(c => !c.isFoil)).toBe(true);
  });

  it('makes a card foil when the random roll falls under the foil chance', () => {
    const pack = new StandardBoosterPack(pool, () => 0.01);

    const contents = pack.getContents(options);

    expect(contents).toHaveLength(8);
    expect(contents.every(c => c.isFoil)).toBe(true);
  });

  it('never puts a Common in the guaranteed rare slot, even on a roll of exactly 0', () => {
    const pack = new StandardBoosterPack(pool, () => 0);

    const contents = pack.getContents(options);

    expect(rarityOf(contents[7].blueprintId)).toBe(RARITIES.RARE);
  });
});

/** Returns the given values in order, then keeps returning the last one. */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};

const rerollOptions = {
  foilChance: 0.05,
  blueprintWeightModifier: () => 1,
  rerollRates: {
    [RARITIES.COMMON]: {
      [RARITIES.COMMON]: 85,
      [RARITIES.RARE]: 12,
      [RARITIES.EPIC]: 2.5,
      [RARITIES.LEGENDARY]: 0.5
    },
    [RARITIES.RARE]: { [RARITIES.RARE]: 85, [RARITIES.EPIC]: 12, [RARITIES.LEGENDARY]: 3 },
    [RARITIES.EPIC]: { [RARITIES.EPIC]: 90, [RARITIES.LEGENDARY]: 10 },
    [RARITIES.LEGENDARY]: { [RARITIES.LEGENDARY]: 100 }
  }
};

const packOf = (...ids: string[]) => ids.map(blueprintId => ({ blueprintId, isFoil: false }));

describe('StandardBoosterPack reroll', () => {
  it('replaces the card with a different card of the same rarity when the roll stays in that rarity band', () => {
    // rarity roll 0.5 -> 50 of 100 falls in the Common band (0-85)
    const boosterPack = new StandardBoosterPack(pool, () => 0.5);
    const contents = packOf('common-0', 'common-1', 'rare-0');

    const result = boosterPack.reroll(contents, 0, rerollOptions);

    expect(result.from).toEqual({
      blueprintId: 'common-0',
      isFoil: false,
      rarity: RARITIES.COMMON
    });
    expect(result.to.rarity).toBe(RARITIES.COMMON);
    expect(rarityOf(result.to.blueprintId)).toBe(RARITIES.COMMON);
    expect(['common-0', 'common-1']).not.toContain(result.to.blueprintId);
  });

  it('upgrades the card to a higher rarity when the roll lands in that rarity band', () => {
    // rarity roll 0.9 -> 90 of 100 falls in the Rare band (85-97)
    const boosterPack = new StandardBoosterPack(pool, () => 0.9);
    const contents = packOf('common-0', 'common-1', 'rare-0');

    const result = boosterPack.reroll(contents, 0, rerollOptions);

    expect(result.to.rarity).toBe(RARITIES.RARE);
    expect(['rare-1', 'rare-2']).toContain(result.to.blueprintId);
  });

  it('never lands on a rarity below the original, even if the rates allow it', () => {
    const boosterPack = new StandardBoosterPack(pool, () => 0);
    const contents = packOf('rare-0');

    const result = boosterPack.reroll(contents, 0, {
      ...rerollOptions,
      rerollRates: { [RARITIES.RARE]: { [RARITIES.COMMON]: 99, [RARITIES.RARE]: 1 } }
    });

    expect(result.to.rarity).toBe(RARITIES.RARE);
  });

  it('keeps the original rarity when the rates have no usable row for it', () => {
    const boosterPack = new StandardBoosterPack(pool, () => 0.5);
    const contents = packOf('epic-0', 'rare-0');

    const result = boosterPack.reroll(contents, 1, { ...rerollOptions, rerollRates: {} });

    expect(result.to.rarity).toBe(RARITIES.RARE);
  });

  it('falls back to any other card of the rolled rarity when every one is already in the pack', () => {
    // roll 0.5 -> Rare band; all three rares are in the pack
    const boosterPack = new StandardBoosterPack(pool, () => 0.5);
    const contents = packOf('rare-0', 'rare-1', 'rare-2');

    const result = boosterPack.reroll(contents, 0, rerollOptions);

    expect(result.to.rarity).toBe(RARITIES.RARE);
    expect(['rare-1', 'rare-2']).toContain(result.to.blueprintId);
  });

  it('keeps a foil card foil', () => {
    // every roll, including the foil one, is far above the 5% foil chance
    const boosterPack = new StandardBoosterPack(pool, () => 0.5);
    const contents = [{ blueprintId: 'common-0', isFoil: true }];

    const result = boosterPack.reroll(contents, 0, rerollOptions);

    expect(result.from.isFoil).toBe(true);
    expect(result.to.isFoil).toBe(true);
  });

  it('rolls the foil chance again for a non-foil card', () => {
    const contents = packOf('common-0');
    // rolls in order: rarity, card pick, foil
    const lucky = new StandardBoosterPack(pool, sequence(0.5, 0.5, 0.01));
    const unlucky = new StandardBoosterPack(pool, sequence(0.5, 0.5, 0.06));

    expect(lucky.reroll(contents, 0, rerollOptions).to.isFoil).toBe(true);
    expect(unlucky.reroll(contents, 0, rerollOptions).to.isFoil).toBe(false);
  });

  it('only rerolls a Legendary into another Legendary', () => {
    const legendaryPool = [...pool, card('legendary-1', RARITIES.LEGENDARY)];
    const boosterPack = new StandardBoosterPack(legendaryPool, () => 0.99);
    const contents = packOf('legendary-0');

    const result = boosterPack.reroll(contents, 0, rerollOptions);

    expect(result.to).toEqual({
      blueprintId: 'legendary-1',
      isFoil: false,
      rarity: RARITIES.LEGENDARY
    });
  });
});
