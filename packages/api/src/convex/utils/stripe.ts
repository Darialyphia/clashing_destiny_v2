import Stripe from 'stripe';
import { AppError } from './error';

let client: Stripe | null = null;

export const getStripe = () => {
  if (client) return client;
  const apiKey = process.env.STRIPE_SECRET_KEY;
  if (!apiKey) throw new AppError('STRIPE_SECRET_KEY is not configured');
  client = new Stripe(apiKey);
  return client;
};
