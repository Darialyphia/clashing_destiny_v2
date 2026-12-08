import { v } from 'convex/values';
import { StripeSubscriptions } from '@convex-dev/stripe';
import { action, internalQuery, query } from './_generated/server';
import { components, internal } from './_generated/api';
import { SessionReadRepository } from './auth/repositories/session.repository';
import type { Id } from './_generated/dataModel';
import { AppError } from './utils/error';
import { parsePremiumPacks } from './currency/premiumPurchase';

const stripeClient = new StripeSubscriptions(components.stripe, {});

const getAppUrl = () => {
  const url = process.env.APP_URL;
  if (!url) throw new AppError('APP_URL is not configured');
  return url.replace(/\/$/, '');
};

export const getSessionUser = internalQuery({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }) => {
    const session = await new SessionReadRepository({ db: ctx.db }).getValidSession(
      sessionId as Id<'authSessions'>
    );
    if (!session) return null;
    const user = await ctx.db.get(session.userId);
    if (!user) return null;
    return { userId: user._id, email: user.email, username: user.username };
  }
});

export const createPaymentCheckout = action({
  args: { sessionId: v.string(), priceId: v.string() },
  handler: async (
    ctx,
    { sessionId, priceId }
  ): Promise<{ sessionId: string; url: string | null }> => {
    const user: { userId: Id<'users'>; email: string; username: string } | null =
      await ctx.runQuery(internal.stripe.getSessionUser, { sessionId });
    if (!user) throw new AppError('Unauthorized');

    const premiumAmount = parsePremiumPacks(process.env.STRIPE_PREMIUM_PACKS)[priceId];
    if (!premiumAmount) throw new AppError('Invalid price');

    const { customerId } = await stripeClient.getOrCreateCustomer(ctx, {
      userId: user.userId,
      email: user.email,
      name: user.username
    });

    const appUrl = getAppUrl();
    return stripeClient.createCheckoutSession(ctx, {
      mode: 'payment',
      priceId,
      customerId,
      successUrl: `${appUrl}/shop?checkout=success`,
      cancelUrl: `${appUrl}/shop?checkout=cancel`,
      // read back by the checkout webhook to grant the premium currency
      metadata: { userId: user.userId, premiumAmount: String(premiumAmount) },
      paymentIntentMetadata: { userId: user.userId },
      params: { managed_payments: { enabled: true } }
    });
  }
});

export const myPayments = query({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }) => {
    const session = await new SessionReadRepository({ db: ctx.db }).getValidSession(
      sessionId as Id<'authSessions'>
    );
    if (!session) throw new AppError('Unauthorized');
    return ctx.runQuery(components.stripe.public.listPaymentsByUserId, {
      userId: session.userId
    });
  }
});
