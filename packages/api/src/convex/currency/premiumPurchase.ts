// Stripe price id -> amount of premium currency that price buys
export type PremiumPacks = Record<string, number>;

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

export const parsePremiumPacks = (raw: string | undefined): PremiumPacks => {
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('STRIPE_PREMIUM_PACKS must be a JSON object of priceId -> amount');
  }
  for (const [priceId, amount] of Object.entries(parsed)) {
    if (!isPositiveInteger(amount)) {
      throw new Error(`STRIPE_PREMIUM_PACKS: invalid amount for ${priceId}`);
    }
  }
  return parsed as PremiumPacks;
};

// everything checkout and the webhook need: without it, premium currency can't be sold
export const isPremiumCurrencyConfigured = (
  env: Record<string, string | undefined>
): boolean => {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET || !env.APP_URL) return false;
  try {
    return Object.keys(parsePremiumPacks(env.STRIPE_PREMIUM_PACKS)).length > 0;
  } catch {
    return false;
  }
};

export interface PremiumPurchase {
  userId: string;
  amount: number;
  checkoutSessionId: string;
  // what the player paid with: the local currency when Stripe converted the price
  currency: string | null;
}

// how much of a purchase's premium currency should be taken back once `reversedAmount`
// of its `chargeAmount` (both in the charge's smallest currency unit) was refunded or disputed
export const premiumRevocationTarget = ({
  purchasedAmount,
  chargeAmount,
  reversedAmount
}: {
  purchasedAmount: number;
  chargeAmount: number;
  reversedAmount: number;
}): number => {
  if (reversedAmount <= 0) return 0;
  if (reversedAmount >= chargeAmount) return purchasedAmount;
  return Math.ceil((purchasedAmount * reversedAmount) / chargeAmount);
};

export interface CheckoutSessionLike {
  id: string;
  mode: string;
  payment_status: string;
  metadata: Record<string, string> | null;
  currency: string | null;
  presentment_details?: { presentment_currency: string };
}

// metadata is written server-side when the checkout session is created, so it can be trusted
export const premiumPurchaseFromCheckoutSession = (
  session: CheckoutSessionLike
): PremiumPurchase | null => {
  if (session.mode !== 'payment' || session.payment_status !== 'paid') return null;

  const userId = session.metadata?.userId;
  const amount = Number(session.metadata?.premiumAmount);
  if (!userId || !isPositiveInteger(amount)) return null;

  return {
    userId,
    amount,
    checkoutSessionId: session.id,
    currency: session.presentment_details?.presentment_currency ?? session.currency
  };
};
