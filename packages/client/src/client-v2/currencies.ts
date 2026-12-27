import { CURRENCY_TYPES, type CurrencyType } from '@game/api';

export type CurrencyLook = {
  name: string;
  icon: string;
  /** its place in the top bar: `[data-wallet]` */
  wallet: string;
  /** the sparks it is spent and earned with */
  colors: string[];
};

export const CURRENCIES: Record<CurrencyType, CurrencyLook> = {
  [CURRENCY_TYPES.GOLD]: {
    name: 'gold',
    icon: 'icons/currency-gold',
    wallet: 'gold',
    colors: ['#ffe28a', '#f0b63c', '#fff6cf']
  },
  [CURRENCY_TYPES.PREMIUM]: {
    name: 'gems',
    icon: 'icons/currency-gem',
    wallet: 'premium',
    colors: ['#ff9fd2', '#d93a8a', '#ffe3f1']
  },
  [CURRENCY_TYPES.CRAFTING_SHARDS]: {
    name: 'shards',
    icon: 'icons/currency-shard',
    wallet: 'shards',
    colors: ['#ffffff', '#8df0ff', '#4aa8ff']
  }
};

/** Null in the pages that hide the top bar. */
export const findWallet = (currency: CurrencyType) =>
  document.querySelector(`[data-wallet="${CURRENCIES[currency].wallet}"]`);
