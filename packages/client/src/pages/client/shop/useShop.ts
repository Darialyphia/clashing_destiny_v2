import {
  useAuthedAction,
  useAuthedMutation,
  useAuthedQuery
} from '@/auth/composables/useAuth';
import {
  api,
  BOOSTER_PACKS_CATALOG,
  COSMETIC_KINDS,
  CURRENCY_TYPES,
  premiumMonetaryValue,
  SHOP_CATEGORIES,
  type CurrencyType,
  type GetCatalogByCategoryOutput,
  type PremiumPack,
  type ShopCategory
} from '@game/api';
import { shopCatalog } from '@game/api/src/convex/shop/catalog';
import { FOIL_EFFECTS } from '@game/engine/src/card/foil-effects';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';
import { useConvexAction } from '@/convex/composables';
import type { InjectionKey, Ref } from 'vue';

export type CatalogOffer = GetCatalogByCategoryOutput['items'][number];

export const useCatalogByCategory = (
  category: MaybeRefOrGetter<ShopCategory>
) => {
  const categoryId = computed(() => toValue(category).id);
  const query = useAuthedQuery(
    api.shop.catalogByCategory,
    computed(() => ({ category: categoryId.value }))
  );

  // the query keeps the previous category's result until the new one arrives:
  // hide it, or the old offers play their enter animation before being swapped out
  const loadedCategoryId = ref(
    query.data.value === undefined ? null : categoryId.value
  );
  watch(query.data, () => {
    loadedCategoryId.value = categoryId.value;
  });
  const isCurrent = computed(() => loadedCategoryId.value === categoryId.value);

  return {
    ...query,
    data: computed(() => (isCurrent.value ? query.data.value : undefined)),
    isLoading: computed(() => !isCurrent.value || query.isLoading.value)
  };
};

export const useShopPurchase = (
  onSuccess?: () => void,
  onError?: (err: Error) => void
) => {
  return useAuthedMutation(api.shop.purchaseItem, {
    onSuccess,
    onError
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

export const formatPrice = (
  pack: Pick<PremiumPack, 'unitAmount' | 'currency'>
) => {
  const formatter = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: pack.currency
  });
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(pack.unitAmount / 10 ** fractionDigits);
};

export const formatAmount = (amount: number) => amount.toLocaleString();

/** The real money value of a price in gems; the other currencies can't be bought, so they have none. */
export const getRealPrice = (
  amount: number,
  currency: CurrencyType,
  gemReferencePack: PremiumPack | null
) => {
  if (currency !== CURRENCY_TYPES.PREMIUM || !gemReferencePack) return null;
  return formatPrice(premiumMonetaryValue(amount, gemReferencePack));
};

// The categories with no offer for sale right now, so the sidebar can say they are coming.
// The catalog is static, its availability rules only depend on the date.
export const getEmptyCategoryIds = (now = new Date()) => {
  const stocked = new Set(
    shopCatalog
      .filter(offer => offer.availability.every(rule => rule.isAvailable(now)))
      .map(offer => offer.category.id)
  );
  return new Set(
    Object.values(SHOP_CATEGORIES)
      .map(category => category.id)
      .filter(id => !stocked.has(id))
  );
};

// The price of one booster pack in an offer made only of booster packs of one type.
const pricePerPack = (offer: CatalogOffer, currency: CurrencyType) => {
  if (offer.contents.length !== 1) return null;
  const [reward] = offer.contents;
  if (reward.type !== 'boosterPack') return null;
  const price = offer.price.find(p => p.currency === currency);
  if (!price || price.amount === 0) return null;
  return {
    packType: reward.packType,
    unitPrice: price.amount / reward.quantity
  };
};

/**
 * How much cheaper each pack of a booster offer is than in the dearest offer of the same packs, in percent,
 * keyed by sku. Offers that are not cheaper are left out.
 */
export const getBoosterSavings = (offers: CatalogOffer[]) => {
  const savings = new Map<string, number>();
  for (const offer of offers) {
    let best = 0;
    for (const { currency } of offer.price) {
      const own = pricePerPack(offer, currency);
      if (!own) continue;
      const dearest = Math.max(
        ...offers
          .map(other => pricePerPack(other, currency))
          .filter(other => other?.packType === own.packType)
          .map(other => other!.unitPrice)
      );
      // rounded down, so it never overstates the saving
      best = Math.max(best, Math.floor((1 - own.unitPrice / dearest) * 100));
    }
    if (best >= 1) savings.set(offer.sku, best);
  }
  return savings;
};

/** How many more gems per unit of money a pack gives than the reference pack, in percent, rounded down. */
export const getPackBonus = (
  pack: Pick<PremiumPack, 'premiumAmount' | 'unitAmount'>,
  referencePack: Pick<PremiumPack, 'premiumAmount' | 'unitAmount'> | null
) => {
  if (!referencePack) return 0;
  const rate = pack.premiumAmount / pack.unitAmount;
  const referenceRate = referencePack.premiumAmount / referencePack.unitAmount;
  return Math.max(0, Math.floor((rate / referenceRate - 1) * 100));
};

/** The pack giving the most gems per unit of money, when it gives more than the others. */
export const getBestValuePack = (packs: PremiumPack[]) => {
  if (packs.length < 2) return null;
  const best = packs.reduce((best, pack) =>
    pack.premiumAmount / pack.unitAmount > best.premiumAmount / best.unitAmount
      ? pack
      : best
  );
  return packs.some(
    pack =>
      pack.premiumAmount / pack.unitAmount <
      best.premiumAmount / best.unitAmount
  )
    ? best
    : null;
};

/** The cheapest pack that covers a shortfall of gems, or the biggest one when none does. */
export const getPackForShortfall = (
  packs: PremiumPack[],
  shortfall: number
) => {
  if (!packs.length) return null;
  const sorted = [...packs].sort((a, b) => a.unitAmount - b.unitAmount);
  return (
    sorted.find(pack => pack.premiumAmount >= shortfall) ??
    sorted.reduce((biggest, pack) =>
      pack.premiumAmount > biggest.premiumAmount ? pack : biggest
    )
  );
};

/** The local art of a gem pack, sharper than the copy uploaded to Stripe. */
export const getPackImage = (
  pack: Pick<PremiumPack, 'premiumAmount' | 'image'>,
  assets: Record<string, { path: string }>
) => assets[`shop/gems-${pack.premiumAmount}`]?.path ?? pack.image;

export const GEMS_ACCENT = 'hsl(330 85% 62%)';

const CATEGORY_ACCENTS: Partial<Record<ShopCategory['id'], string>> = {
  [SHOP_CATEGORIES.BOOSTER_PACKS.id]: 'hsl(188 90% 55%)',
  [SHOP_CATEGORIES.STARTER_DECKS.id]: 'hsl(145 60% 55%)',
  [SHOP_CATEGORIES.BUNDLES.id]: 'hsl(42 95% 60%)',
  [SHOP_CATEGORIES.CARD_SKINS.id]: 'hsl(20 85% 60%)',
  [SHOP_CATEGORIES.ALT_ARTS.id]: 'hsl(265 75% 68%)',
  [SHOP_CATEGORIES.AVATARS.id]: 'hsl(210 80% 62%)',
  [SHOP_CATEGORIES.EMOTES.id]: 'hsl(50 95% 62%)'
};

/** The color an offer's stage is lit with: its foil effect's own, or its category's. */
export const getOfferAccent = (offer: CatalogOffer) => {
  const cosmetic = offer.contents.find(reward => reward.type === 'cosmetic');
  if (cosmetic?.kind === COSMETIC_KINDS.FOIL_EFFECT) {
    return FOIL_EFFECT_DISPLAY[cosmetic.itemId].color;
  }
  return CATEGORY_ACCENTS[offer.category.id] ?? 'hsl(265 70% 65%)';
};

export type OfferContentLine = {
  key: string;
  quantity: number | null;
  label: string;
  currency?: CurrencyType;
  icon?: string;
};

const CURRENCY_NAMES: Record<CurrencyType, string> = {
  [CURRENCY_TYPES.GOLD]: 'Gold',
  [CURRENCY_TYPES.PREMIUM]: 'Gems',
  [CURRENCY_TYPES.CRAFTING_SHARDS]: 'Crafting Shards'
};

export const getCurrencyName = (currency: CurrencyType) =>
  CURRENCY_NAMES[currency];

/** What an offer gives, one line per reward, when it is bought `times` times. */
export const getOfferContents = (
  offer: CatalogOffer,
  times = 1
): OfferContentLine[] =>
  offer.contents.map((reward, index) => {
    const key = `${reward.type}-${index}`;
    if (reward.type === 'boosterPack') {
      const name = BOOSTER_PACKS_CATALOG[reward.packType].name;
      const quantity = reward.quantity * times;
      return {
        key,
        quantity,
        label: quantity > 1 ? `${name}s` : name,
        icon: 'i-game-icons-card-random'
      };
    }
    if (reward.type === 'currency') {
      return {
        key,
        quantity: reward.amount * times,
        label: CURRENCY_NAMES[reward.currencyType],
        currency: reward.currencyType
      };
    }
    if (reward.kind === COSMETIC_KINDS.FOIL_EFFECT) {
      return {
        key,
        quantity: null,
        label: `${FOIL_EFFECTS[reward.itemId].name} foil effect`,
        icon: 'i-game-icons-sparkles'
      };
    }
    return {
      key,
      quantity: null,
      label: 'Cosmetic',
      icon: 'i-game-icons-present'
    };
  });

/** The art of the pack an offer made only of booster packs sells, and how many of them it holds. */
export const getBoosterArt = (
  offer: CatalogOffer,
  assets: Record<string, { path: string }>
) => {
  if (offer.contents.length !== 1) return null;
  const [reward] = offer.contents;
  if (reward.type !== 'boosterPack') return null;
  const path =
    assets[`ui/packs/${BOOSTER_PACKS_CATALOG[reward.packType].icon}`]?.path;
  return path ? { path, quantity: reward.quantity } : null;
};

export const getBoosterPackCount = (offer: CatalogOffer) =>
  offer.contents.reduce(
    (total, reward) =>
      reward.type === 'boosterPack' ? total + reward.quantity : total,
    0
  );

/** What the shop page shares with its offers, so one can send the player to the gem packs. */
export type ShopContext = {
  packs: Ref<PremiumPack[]>;
  isPremiumCurrencyEnabled: Ref<boolean>;
  gemReferencePack: Ref<PremiumPack | null>;
  bestValuePack: Ref<PremiumPack | null>;
  showGems: () => void;
};

export const SHOP_CONTEXT: InjectionKey<ShopContext> = Symbol('shop-context');

export const useShopContext = () => {
  const context = inject(SHOP_CONTEXT);
  if (!context) throw new Error('useShopContext must be used in the shop page');
  return context;
};
