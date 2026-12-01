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
});
