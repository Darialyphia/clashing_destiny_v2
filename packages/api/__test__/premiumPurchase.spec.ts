import { describe, expect, it } from 'vitest';
import {
  parsePremiumPacks,
  premiumPurchaseFromCheckoutSession
} from '../src/convex/currency/premiumPurchase';

const paidSession = {
  id: 'cs_test_123',
  mode: 'payment',
  payment_status: 'paid',
  metadata: { userId: 'user_1', premiumAmount: '500' }
};

describe('premiumPurchaseFromCheckoutSession', () => {
  it('returns the purchase for a paid payment session', () => {
    expect(premiumPurchaseFromCheckoutSession(paidSession)).toEqual({
      userId: 'user_1',
      amount: 500,
      checkoutSessionId: 'cs_test_123'
    });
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
