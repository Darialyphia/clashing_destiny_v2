import {
  useAuthedAction,
  useAuthedMutation,
  useAuthedQuery
} from '@/auth/composables/useAuth';
import { api, type PremiumPack, type ShopCategory } from '@game/api';
import { useConvexAction, useConvexQuery } from '@convex-vue/core';

export const usePremiumCurrencyEnabled = () => {
  const { data } = useConvexQuery(api.stripe.premiumCurrencyStatus, {});
  return computed(() => data.value?.premiumCurrencyEnabled ?? false);
};

export const useCatalogByCategory = (
  category: MaybeRefOrGetter<ShopCategory>
) => {
  return useAuthedQuery(
    api.shop.catalogByCategory,
    computed(() => ({ category: toValue(category).id }))
  );
};

export const useShopPurchase = (onSuccess?: () => void) => {
  return useAuthedMutation(api.shop.purchaseItem, {
    onSuccess
  });
};

// packs are read from the Stripe catalog by an action, so they are fetched once rather than subscribed to
export const usePremiumPacks = (enabled: MaybeRefOrGetter<boolean>) => {
  const packs = ref<PremiumPack[]>([]);
  const { mutate, isLoading, error } = useConvexAction(
    api.stripe.listPremiumPacks,
    {
      onSuccess(data) {
        packs.value = data;
      }
    }
  );
  const load = () => mutate({});
  watch(
    () => toValue(enabled),
    isEnabled => {
      if (isEnabled) load();
    },
    { immediate: true }
  );

  return { packs, isLoading, error, reload: load };
};

export const useBuyPremiumPack = (onError?: (err: Error) => void) => {
  return useAuthedAction(api.stripe.createPaymentCheckout, {
    onSuccess({ url }) {
      if (url) window.location.href = url;
    },
    onError
  });
};

export const formatPrice = (pack: Pick<PremiumPack, 'unitAmount' | 'currency'>) => {
  const formatter = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: pack.currency
  });
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(pack.unitAmount / 10 ** fractionDigits);
};
