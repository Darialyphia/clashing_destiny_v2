import { httpRouter, type GenericActionCtx, type GenericDataModel } from 'convex/server';
import { registerRoutes } from '@convex-dev/stripe';
import type Stripe from 'stripe';
import { components, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  premiumPurchaseFromCheckoutSession,
  premiumRevocationTarget,
  type CheckoutSessionLike
} from './currency/premiumPurchase';
import { getStripe } from './utils/stripe';

type Ctx = GenericActionCtx<GenericDataModel>;

const grantPremiumPurchase = async (
  ctx: Ctx,
  event: { data: { object: CheckoutSessionLike } }
) => {
  const purchase = premiumPurchaseFromCheckoutSession(event.data.object);
  if (!purchase) return;

  await ctx.runMutation(internal.currency.grantPremiumPurchase, {
    userId: purchase.userId as Id<'users'>,
    amount: purchase.amount,
    checkoutSessionId: purchase.checkoutSessionId,
    currency: purchase.currency
  });
};

const objectId = (value: string | { id: string } | null) =>
  typeof value === 'string' ? value : (value?.id ?? null);

// the checkout session holds who bought how much: charges and disputes only point to the payment intent
const premiumPurchaseForPaymentIntent = async (paymentIntentId: string | null) => {
  if (!paymentIntentId) return null;
  const { data } = await getStripe().checkout.sessions.list({
    payment_intent: paymentIntentId,
    limit: 1
  });
  return data[0] ? premiumPurchaseFromCheckoutSession(data[0]) : null;
};

const revokeRefundedPremium = async (
  ctx: Ctx,
  event: Stripe.ChargeRefundedEvent
) => {
  const charge = event.data.object;
  const purchase = await premiumPurchaseForPaymentIntent(objectId(charge.payment_intent));
  if (!purchase) return;

  await ctx.runMutation(internal.currency.revokePremiumPurchase, {
    userId: purchase.userId as Id<'users'>,
    targetAmount: premiumRevocationTarget({
      purchasedAmount: purchase.amount,
      chargeAmount: charge.amount,
      reversedAmount: charge.amount_refunded
    }),
    chargeId: charge.id
  });
};

const revokeDisputedPremium = async (
  ctx: Ctx,
  event: Stripe.ChargeDisputeClosedEvent
) => {
  const dispute = event.data.object;
  if (dispute.status !== 'lost') return;

  const purchase = await premiumPurchaseForPaymentIntent(objectId(dispute.payment_intent));
  if (!purchase) return;

  // a lost dispute takes back the whole payment
  await ctx.runMutation(internal.currency.revokePremiumPurchase, {
    userId: purchase.userId as Id<'users'>,
    targetAmount: purchase.amount,
    chargeId: objectId(dispute.charge)!
  });
};

const http = httpRouter();

registerRoutes(http, components.stripe, {
  webhookPath: '/stripe/webhook',
  events: {
    'checkout.session.completed': grantPremiumPurchase,
    // delayed payment methods complete the session unpaid, then send this once paid
    'checkout.session.async_payment_succeeded': grantPremiumPurchase,
    'charge.refunded': revokeRefundedPremium,
    'charge.dispute.closed': revokeDisputedPremium
  }
});

export default http;
