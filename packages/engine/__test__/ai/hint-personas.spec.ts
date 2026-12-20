import { describe, expect, it } from 'vitest';
import { mergeMinionTraits, type MinionPersona } from '../../src/ai/hint-personas';

// hints only receive these as arguments: the merge itself never looks at them
const game = {} as any;
const card = {} as any;
const target = {} as any;

const makePersona = (): MinionPersona => ({
  getAbilityThreat: () => 10,
  shouldAttack: () => 20,
  shouldScore: () => 30,
  shouldMove: () => 40,
  shouldPlay: () => 50,
  shouldSummonAt: () => 60,
  getPlayTiming: () => 0
});

describe('mergeMinionTraits', () => {
  it('passes the persona score to the trait as its base', () => {
    const merged = mergeMinionTraits(makePersona(), {
      shouldAttack: (_game, _card, _target, base) => base + 5
    });

    expect(merged.shouldAttack(game, card, target)).toBe(25);
  });

  it('chains the traits in order, each one receiving the previous score', () => {
    const merged = mergeMinionTraits(
      makePersona(),
      { shouldScore: (_game, _card, base) => base + 10 },
      { shouldScore: (_game, _card, base) => base * 2 }
    );

    expect(merged.shouldScore(game, card)).toBe(80);
  });

  it('lets a trait override the score entirely', () => {
    const merged = mergeMinionTraits(makePersona(), { shouldMove: () => -1000 });

    expect(merged.shouldMove(game, card, {} as any)).toBe(-1000);
  });

  it('passes the hint arguments to every trait', () => {
    const merged = mergeMinionTraits(makePersona(), {
      shouldAttack: (_game, _card, t, base) => (t === target ? base + 100 : base)
    });

    expect(merged.shouldAttack(game, card, target)).toBe(120);
  });

  it('keeps the persona hints that no trait adjusts', () => {
    const persona = makePersona();
    const merged = mergeMinionTraits(persona, {
      shouldAttack: (_game, _card, _target, base) => base + 5
    });

    expect(merged.shouldPlay).toBe(persona.shouldPlay);
  });

  it('does not mutate the original persona', () => {
    const persona = makePersona();
    const original = { ...persona };

    const merged = mergeMinionTraits(persona, {
      shouldAttack: (_game, _card, _target, base) => base + 5
    });

    expect(merged).not.toBe(persona);
    expect(persona).toEqual(original);
    expect(persona.shouldAttack(game, card, target)).toBe(20);
  });
});
