import { describe, expect, it } from 'vitest';
import { RARITIES } from '@game/engine/src/card/card.enums';
import { bestRarity, buildUpDuration } from './packRarity';

describe('bestRarity', () => {
  it('returns the highest rarity of the pack', () => {
    expect(bestRarity([RARITIES.COMMON, RARITIES.EPIC, RARITIES.RARE])).toBe(
      RARITIES.EPIC
    );
  });

  it('ranks basic cards like commons', () => {
    expect(bestRarity([RARITIES.BASIC, RARITIES.BASIC])).toBe(RARITIES.BASIC);
    expect(bestRarity([RARITIES.BASIC, RARITIES.RARE])).toBe(RARITIES.RARE);
  });
});

describe('buildUpDuration', () => {
  it('lasts about 2.5s when the best card is common', () => {
    expect(buildUpDuration(RARITIES.COMMON)).toBe(2500);
  });

  it('lasts about 4s when the best card is legendary', () => {
    expect(buildUpDuration(RARITIES.LEGENDARY)).toBe(4000);
  });

  it('scales by rarity in between', () => {
    expect(buildUpDuration(RARITIES.RARE)).toBe(3000);
    expect(buildUpDuration(RARITIES.EPIC)).toBe(3500);
  });

  it('shortens to a gentle glow with reduced motion', () => {
    expect(buildUpDuration(RARITIES.LEGENDARY, { reducedMotion: true })).toBe(
      1000
    );
  });
});
