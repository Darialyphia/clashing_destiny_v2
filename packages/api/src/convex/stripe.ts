import { v } from 'convex/values';
import { StripeSubscriptions } from '@convex-dev/stripe';
import { action, internalQuery, query } from './_generated/server';
import { components, internal } from './_generated/api';
import { SessionReadRepository } from './auth/repositories/session.repository';
import type { Id } from './_generated/dataModel';
import { AppError } from './utils/error';
import {
  isPremiumCurrencyConfigured,
  parsePremiumPacks
} from './currency/premiumPurchase';
import { getStripe } from './utils/stripe';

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

// lets a deployment ship without Stripe configured: the client hides gem packs until it is
export const premiumCurrencyStatus = query({
  args: {},
  handler: async (): Promise<{ premiumCurrencyEnabled: boolean }> => ({
    premiumCurrencyEnabled: isPremiumCurrencyConfigured(process.env)
  })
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
    if (!isPremiumCurrencyConfigured(process.env)) {
      throw new AppError('Premium currency is not available');
    }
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

export interface PremiumPack {
  priceId: string;
  premiumAmount: number;
  name: string;
  description: string | null;
  image: string | null;
  // in the currency's smallest unit, tax included
  unitAmount: number;
  currency: string;
}

export const listPremiumPacks = action({
  args: {},
  handler: async (): Promise<PremiumPack[]> => {
    const packs = parsePremiumPacks(process.env.STRIPE_PREMIUM_PACKS);
    // name, image and price are managed in the Stripe catalog so they never drift from what checkout charges
    const prices = await Promise.all(
      Object.keys(packs).map(priceId =>
        getStripe().prices.retrieve(priceId, { expand: ['product'] })
      )
    );

    return prices
      .flatMap(price => {
        const product = price.product;
        if (!price.active || price.unit_amount === null) return [];
        if (typeof product === 'string' || product.deleted || !product.active) return [];
        return [
          {
            priceId: price.id,
            premiumAmount: packs[price.id],
            name: product.name,
            description: product.description,
            image: product.images[0] ?? null,
            unitAmount: price.unit_amount,
            currency: price.currency
          }
        ];
      })
      .sort((a, b) => a.unitAmount - b.unitAmount);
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
