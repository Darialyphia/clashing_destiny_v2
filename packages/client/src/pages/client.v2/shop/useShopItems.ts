import {
  BOOSTER_PACKS_CATALOG,
  COSMETIC_KINDS,
  CURRENCY_TYPES,
  premiumReferencePack,
  SHOP_CATEGORIES,
  type EmoteId,
  type PremiumPack,
  type ShopCategory
} from '@game/api';
import type { PackType } from '@game/api/src/convex/card/card.constants';
import type { BoardSkinId } from '@game/engine/src/board/board-skins';
import type { CardSkinId } from '@game/engine/src/card/card-skins';
import type { FoilEffectId } from '@game/engine/src/card/foil-effects';
import { assets } from '@/assets';
import {
  getBestValuePack,
  getBoosterArt,
  getBoosterSavings,
  getEmptyCategoryIds,
  getPackBonus,
  getPackImage,
  useCatalogByCategory,
  usePremiumPacks,
  type CatalogOffer
} from '@/pages/client/shop/useShop';
import {
  SHOP_GEMS_CATEGORY,
  usePremiumCurrencyEnabled
} from '@/player/composables/usePremiumCurrency';

/** Something the shop sells: an offer of the catalogue, or gems for money. */
export type ShopItem = {
  id: string;
  name: string;
  description: string;
  image: string | null;
  ribbon: string | null;
  packCount: number;
  shards: number;
  cardSkinId?: CardSkinId;
  foilEffectId?: FoilEffectId;
  boardSkinId?: BoardSkinId;
  /** can't be bought again */
  isOwned: boolean;
} & (
  | { offer: CatalogOffer; gemPack?: undefined }
  | { offer?: undefined; gemPack: PremiumPack }
);

const LABELS: Partial<Record<ShopCategory['id'], string>> = {
  [SHOP_CATEGORIES.BOOSTER_PACKS.id]: 'Packs',
  [SHOP_CATEGORIES.CARD_SKINS.id]: 'Card skins',
  [SHOP_CATEGORIES.FOIL_EFFECTS.id]: 'Foil effects',
  [SHOP_CATEGORIES.EMOTES.id]: 'Emotes'
};
// the catalogue has no text for them yet
const SKIN_TEXTS: Partial<Record<CardSkinId, string>> = {
  'hollow-tree': 'Every card of a deck, deep in a hollow forest.',
  'crimson-battleground': 'Every card of a deck, on a blood-red battlefield.'
};

const PACKS: Record<PackType, { name: string; set: string }> = {
  CORE_STANDARD: { name: 'Core Booster Pack', set: 'Core' }
};

const amountOf = (count: number, word: string) =>
  `${count.toLocaleString('en')} ${word}${count === 1 ? '' : 's'}`;

const toItem = (offer: CatalogOffer, saving?: number): ShopItem => {
  let packCount = 0;
  let cardCount = 0;
  let shards = 0;
  let cardSkinId: CardSkinId | undefined;
  let foilEffectId: FoilEffectId | undefined;
  let boardSkinId: BoardSkinId | undefined;
  let emoteId: EmoteId | undefined;
  for (const reward of offer.contents) {
    if (reward.type === 'boosterPack') {
      const { packSize } = BOOSTER_PACKS_CATALOG[reward.packType];
      packCount += reward.quantity;
      cardCount += reward.quantity * packSize;
    } else if (reward.type === 'currency') {
      if (reward.currencyType === CURRENCY_TYPES.CRAFTING_SHARDS) {
        shards += reward.amount;
      }
    } else if (reward.kind === COSMETIC_KINDS.CARD_SKIN) {
      cardSkinId = reward.itemId;
    } else if (reward.kind === COSMETIC_KINDS.BOARD_SKIN) {
      boardSkinId = reward.itemId;
    } else if (reward.kind === COSMETIC_KINDS.EMOTE) {
      emoteId = reward.itemId;
    } else foilEffectId = reward.itemId;
  }

  let { name, description } = offer;
  const packArt = getBoosterArt(offer, assets);
  if (packArt && offer.contents[0].type === 'boosterPack') {
    const pack = PACKS[offer.contents[0].packType];
    name = packCount === 1 ? pack.name : `${packCount} ${pack.name}s`;
    description = `${cardCount} cards from the ${pack.set} set.`;
  } else if (packCount && shards) {
    description = `${amountOf(packCount, 'booster pack')} and ${amountOf(shards, 'crafting shard')}.`;
  } else if (cardSkinId) {
    description ||= SKIN_TEXTS[cardSkinId] ?? 'For every card of a deck.';
  }

  const isFree = offer.price.every(({ amount }) => amount === 0);
  return {
    id: offer.sku,
    name,
    description,
    image:
      packArt?.path ??
      (emoteId && assets[`emotes/${emoteId}`]?.path) ??
      (offer.icon ? (assets[`shop/${offer.icon}`]?.path ?? null) : null),
    ribbon:
      (isFree && 'Free') ||
      (saving && `Save ${saving}%`) ||
      (offer.hot && 'Popular') ||
      null,
    packCount,
    shards,
    cardSkinId,
    foilEffectId,
    boardSkinId,
    isOwned: !offer.canPurchase,
    offer
  };
};

type Shelf = {
  id: string;
  label: string;
  items: ShopItem[];
  isLoading: boolean;
  hasError: boolean;
  /** only for what is not kept up to date by itself */
  reload?: () => void;
};

/** What is sold, by category. The categories with nothing to sell yet are left out. */
export const useShopItems = () => {
  const emptyIds = getEmptyCategoryIds();
  // all of them at once: going from one to the other never waits
  const catalogs = Object.values(SHOP_CATEGORIES)
    .filter(({ id }) => !emptyIds.has(id))
    .map(category => ({ category, ...useCatalogByCategory(category) }));

  // gems are sold for money: they are not in the catalogue
  const areGemsSold = usePremiumCurrencyEnabled();
  const {
    packs: gemPacks,
    isLoading: areGemPacksLoading,
    error: gemPacksError,
    reload: reloadGemPacks
  } = usePremiumPacks(areGemsSold);
  /** gives the value in money of what is sold for gems */
  const gemReference = computed(() => premiumReferencePack(gemPacks.value));

  const gemItems = computed(() => {
    const best = getBestValuePack(gemPacks.value);
    return gemPacks.value.map((pack): ShopItem => {
      const bonus = getPackBonus(pack, gemReference.value);
      const isBest = best?.priceId === pack.priceId;
      return {
        id: pack.priceId,
        name: pack.name,
        description: 'For packs, card skins, boards and foil effects.',
        image: getPackImage(pack, assets),
        ribbon:
          [isBest && 'Best value', bonus && `+${bonus}% gems`]
            .filter(Boolean)
            .join(' · ') || null,
        packCount: 0,
        shards: 0,
        isOwned: false,
        gemPack: pack
      };
    });
  });

  const shelves = computed<Shelf[]>(() => {
    const shelves: Shelf[] = catalogs.map(
      ({ category, data, isLoading, error }) => {
        const offers = data.value?.items ?? [];
        const savings = getBoosterSavings(offers);
        return {
          id: category.id,
          label: LABELS[category.id] ?? category.name,
          items: offers.map(offer => toItem(offer, savings.get(offer.sku))),
          isLoading: isLoading.value,
          hasError: !!error.value
        };
      }
    );
    if (areGemsSold.value) {
      shelves.push({
        id: SHOP_GEMS_CATEGORY,
        label: 'Gems',
        items: gemItems.value,
        isLoading: areGemPacksLoading.value,
        hasError: !!gemPacksError.value,
        reload: () => void reloadGemPacks()
      });
    }
    return shelves;
  });

  return { shelves, gemPacks, gemReference, areGemsSold };
};
