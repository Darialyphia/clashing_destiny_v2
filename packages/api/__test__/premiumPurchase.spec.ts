import { describe, expect, it } from 'vitest';
import {
  parsePremiumPacks,
  premiumPurchaseFromCheckoutSession,
  premiumRevocationTarget,
  isPremiumCurrencyConfigured
} from '../src/convex/currency/premiumPurchase';

describe('premiumRevocationTarget', () => {
  it('revokes everything on a full refund', () => {
    expect(
      premiumRevocationTarget({
        purchasedAmount: 450,
        chargeAmount: 500,
        reversedAmount: 500
      })
    ).toBe(450);
  });

  it('revokes proportionally on a partial refund', () => {
    expect(
      premiumRevocationTarget({
        purchasedAmount: 450,
        chargeAmount: 500,
        reversedAmount: 250
      })
    ).toBe(225);
  });

  it('rounds up so a partial refund never leaves a fraction unrevoked', () => {
    expect(
      premiumRevocationTarget({
        purchasedAmount: 450,
        chargeAmount: 500,
        reversedAmount: 1
      })
    ).toBe(1);
  });

  it('never revokes more than was purchased', () => {
    expect(
      premiumRevocationTarget({
        purchasedAmount: 450,
        chargeAmount: 500,
        reversedAmount: 600
      })
    ).toBe(450);
  });

  it('revokes nothing when nothing was reversed', () => {
    expect(
      premiumRevocationTarget({
        purchasedAmount: 450,
        chargeAmount: 500,
        reversedAmount: 0
      })
    ).toBe(0);
  });
});

const paidSession = {
  id: 'cs_test_123',
  mode: 'payment',
  payment_status: 'paid',
  metadata: { userId: 'user_1', premiumAmount: '500' },
  currency: 'eur'
};

describe('premiumPurchaseFromCheckoutSession', () => {
  it('returns the purchase for a paid payment session', () => {
    expect(premiumPurchaseFromCheckoutSession(paidSession)).toEqual({
      userId: 'user_1',
      amount: 500,
      checkoutSessionId: 'cs_test_123',
      currency: 'eur'
    });
  });

  it('returns the local currency when Stripe converted the price', () => {
    expect(
      premiumPurchaseFromCheckoutSession({
        ...paidSession,
        presentment_details: { presentment_currency: 'pln' }
      })?.currency
    ).toBe('pln');
  });

  it.each(['unpaid', 'no_payment_required'])(
    'returns nothing while the payment status is %s',
    payment_status => {
      expect(
        premiumPurchaseFromCheckoutSession({ ...paidSession, payment_status })
      ).toBeNull();
    }
  );

  it('returns nothing for a non-payment session', () => {
    expect(
      premiumPurchaseFromCheckoutSession({ ...paidSession, mode: 'subscription' })
    ).toBeNull();
  });

  it.each<{ metadata: Record<string, string> | null }>([
    { metadata: null },
    { metadata: { premiumAmount: '500' } },
    { metadata: { userId: 'user_1' } },
    { metadata: { userId: 'user_1', premiumAmount: '0' } },
    { metadata: { userId: 'user_1', premiumAmount: '12.5' } },
    { metadata: { userId: 'user_1', premiumAmount: 'abc' } }
  ])('returns nothing for metadata %j', ({ metadata }) => {
    expect(premiumPurchaseFromCheckoutSession({ ...paidSession, metadata })).toBeNull();
  });
});

describe('parsePremiumPacks', () => {
  it('returns no packs when unset', () => {
    expect(parsePremiumPacks(undefined)).toEqual({});
  });

  it('parses a priceId -> amount map', () => {
    expect(parsePremiumPacks('{"price_a":100,"price_b":550}')).toEqual({
      price_a: 100,
      price_b: 550
    });
  });

  it.each(['[]', '"x"', '{"price_a":0}', '{"price_a":"100"}', '{"price_a":1.5}'])(
    'rejects %s',
    raw => {
      expect(() => parsePremiumPacks(raw)).toThrow();
    }
  );
});

describe('isPremiumCurrencyConfigured', () => {
  const env = {
    STRIPE_SECRET_KEY: 'sk_test_x',
    STRIPE_WEBHOOK_SECRET: 'whsec_x',
    STRIPE_PREMIUM_PACKS: '{"price_a":450}',
    APP_URL: 'http://localhost:3000'
  };

  it('is enabled when every variable is set', () => {
    expect(isPremiumCurrencyConfigured(env)).toBe(true);
  });

  it.each(Object.keys(env))('is disabled when %s is missing', key => {
    expect(isPremiumCurrencyConfigured({ ...env, [key]: undefined })).toBe(false);
  });

  it.each(['{}', 'not json', '{"price_a":0}'])(
    'is disabled when the packs are %s',
    STRIPE_PREMIUM_PACKS => {
      expect(isPremiumCurrencyConfigured({ ...env, STRIPE_PREMIUM_PACKS })).toBe(false);
    }
  );
});
