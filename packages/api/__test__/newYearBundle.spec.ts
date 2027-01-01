import { describe, expect, it } from 'vitest';
import { CURRENCY_TYPES } from '../src/convex/currency/currency.constants';
import { ShopPurchase } from '../src/convex/shop/shopPurchase';

const sku = 'new_year_2027_bundle';

describe('the Happy New Year bundle of 2027', () => {
  const purchase = new ShopPurchase(sku, CURRENCY_TYPES.GOLD, 1);

  it('gives 2500 gems and 5000 crafting shards', () => {
    expect(purchase.product!.contents).toEqual([
      { type: 'currency', currencyType: CURRENCY_TYPES.PREMIUM, amount: 2500 },
      { type: 'currency', currencyType: CURRENCY_TYPES.CRAFTING_SHARDS, amount: 5000 }
    ]);
  });

  it.each([
    ['2026-12-31T23:59:59.999Z', false],
    ['2027-01-01T00:00:00.000Z', true],
    ['2027-01-31T23:59:59.999Z', true],
    ['2027-02-01T00:00:00.000Z', false]
  ])('at %s, is available: %s', (date, isAvailable) => {
    expect(purchase.isAvailableAt(new Date(date))).toBe(isAvailable);
  });

  it('can only be claimed once', () => {
    expect(purchase.canPurchase([])).toBe(true);
    expect(purchase.canPurchase([{ sku, purchasedAt: new Date() }])).toBe(false);
  });
});
