import { httpRouter, type GenericActionCtx, type GenericDataModel } from 'convex/server';
import { registerRoutes } from '@convex-dev/stripe';
import { components, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  premiumPurchaseFromCheckoutSession,
  type CheckoutSessionLike
} from './currency/premiumPurchase';

const grantPremiumPurchase = async (
  ctx: GenericActionCtx<GenericDataModel>,
  event: { data: { object: CheckoutSessionLike } }
) => {
  const purchase = premiumPurchaseFromCheckoutSession(event.data.object);
  if (!purchase) return;

  await ctx.runMutation(internal.currency.grantPremiumPurchase, {
    userId: purchase.userId as Id<'users'>,
    amount: purchase.amount,
    checkoutSessionId: purchase.checkoutSessionId
  });
};

const http = httpRouter();

registerRoutes(http, components.stripe, {
  webhookPath: '/stripe/webhook',
  events: {
    'checkout.session.completed': grantPremiumPurchase,
    // delayed payment methods complete the session unpaid, then send this once paid
    'checkout.session.async_payment_succeeded': grantPremiumPurchase
  }
});

export default http;
