import { api } from '@game/api';
import { useConvexQuery } from '@/convex/composables';

/** The shop category, in its `category` query, that sells gem packs. */
export const SHOP_GEMS_CATEGORY = 'gems';

/** Gems are hidden while the deployment's Stripe configuration is incomplete. */
export const usePremiumCurrencyEnabled = () => {
  const { data } = useConvexQuery(api.stripe.premiumCurrencyStatus, {});
  return computed(() => data.value?.premiumCurrencyEnabled ?? false);
};
