import { CURRENCY_TYPES, type CurrencyType } from '@game/api';
import { useMe } from '@/auth/composables/useMe';
import { useShopPurchase } from '@/pages/client/shop/useShop';
import { usePremiumCurrencyEnabled } from '@/player/composables/usePremiumCurrency';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import { CURRENCIES, type CurrencyLook } from '../currencies';
import { useStage } from './useStage';

type SoldOffer = {
  sku: string;
  price: { currency: CurrencyType; amount: number }[];
};
export type OfferPrice = CurrencyLook & {
  currency: CurrencyType;
  amount: number;
  /** how much the player lacks */
  shortfall: number;
};

/** Buys an offer of the shop with the wallet. Gems cost money: spending them takes a second press. */
export const useOfferPurchase = (
  offer: () => SoldOffer | null,
  quantity: () => number = () => 1
) => {
  const { data: me } = useMe();
  const { add: addToast } = useToast();
  const { playSound } = useStage();
  const areGemsSold = usePremiumCurrencyEnabled();

  const balanceOf = (currency: CurrencyType) => {
    if (!me.value) return 0;
    const { gold, premium, craftingShards } = me.value.wallet;
    if (currency === CURRENCY_TYPES.GOLD) return gold;
    return currency === CURRENCY_TYPES.PREMIUM ? premium : craftingShards;
  };
  const prices = computed<OfferPrice[]>(() =>
    (offer()?.price ?? []).map(({ currency, amount }) => {
      const total = amount * quantity();
      return {
        ...CURRENCIES[currency],
        currency,
        amount: total,
        shortfall: Math.max(0, total - balanceOf(currency))
      };
    })
  );
  /** how many gems to get first, 0 when there is no need, or no way */
  const missingGems = computed(() => {
    if (!areGemsSold.value) return 0;
    const inGems = prices.value.find(
      ({ currency }) => currency === CURRENCY_TYPES.PREMIUM
    );
    return inGems?.shortfall ?? 0;
  });

  const confirming = ref<CurrencyType | null>(null);
  watch([() => offer()?.sku, quantity], () => {
    confirming.value = null;
  });

  const { mutate, isLoading: isBuying } = useShopPurchase(undefined, error => {
    playSound('sfx_ui_error');
    addToast({
      title: 'Your purchase did not go through',
      description: getErrorMessage(error),
      variant: 'error'
    });
  });
  /** resolves to true once it is bought */
  const buy = async (price: OfferPrice) => {
    const sold = offer();
    if (!sold || isBuying.value) return false;
    if (price.shortfall) {
      playSound('sfx_ui_error');
      addToast({
        title: `You need ${price.shortfall.toLocaleString('en')} more ${price.name}`,
        variant: 'error',
        key: 'not-enough-currency'
      });
      return false;
    }
    const isSpendingGems =
      price.currency === CURRENCY_TYPES.PREMIUM && price.amount > 0;
    if (isSpendingGems && confirming.value !== price.currency) {
      confirming.value = price.currency;
      return false;
    }
    const isBought = await mutate({
      sku: sold.sku,
      quantity: quantity(),
      currencyType: price.currency
    });
    confirming.value = null;
    return !!isBought;
  };

  return { prices, missingGems, confirming, isBuying, buy };
};
