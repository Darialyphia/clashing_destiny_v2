import { describe, expect, it } from 'vitest';
import {
  premiumMonetaryValue,
  premiumReferencePack
} from '../src/convex/currency/premiumValue';

const small = { premiumAmount: 500, unitAmount: 499, currency: 'eur' };
const medium = { premiumAmount: 1050, unitAmount: 999, currency: 'eur' };
const large = { premiumAmount: 2200, unitAmount: 1999, currency: 'eur' };

describe('premiumReferencePack', () => {
  it('has no reference without packs', () => {
    expect(premiumReferencePack([])).toBeNull();
  });

  it('picks the pack without quantity discount, whatever the order', () => {
    expect(premiumReferencePack([small, medium, large])).toBe(small);
    expect(premiumReferencePack([large, medium, small])).toBe(small);
  });

  it('ignores the smallest pack when a promotion makes it the best deal', () => {
    const discounted = { ...small, unitAmount: 199 };
    expect(premiumReferencePack([discounted, medium, large])).toBe(medium);
  });
});

describe('premiumMonetaryValue', () => {
  it('is the price of the pack for the amount it contains', () => {
    expect(premiumMonetaryValue(500, small)).toEqual({
      unitAmount: 499,
      currency: 'eur'
    });
  });

  it('rounds up to the smallest currency unit', () => {
    // 948.1 cents
    expect(premiumMonetaryValue(950, small).unitAmount).toBe(949);
  });

  it('rounds a quantity once', () => {
    // 99.8 cents each
    expect(premiumMonetaryValue(100, small).unitAmount).toBe(100);
    expect(premiumMonetaryValue(100 * 10, small).unitAmount).toBe(998);
  });

  it('is free for a free offer', () => {
    expect(premiumMonetaryValue(0, small).unitAmount).toBe(0);
  });
});
