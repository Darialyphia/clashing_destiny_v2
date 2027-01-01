import { BOARD_SKINS, type BoardSkinId } from '@game/engine/src/board/board-skins';
import { CARD_SKINS, type CardSkinId } from '@game/engine/src/card/card-skins';
import { FOIL_EFFECTS, type FoilEffectId } from '@game/engine/src/card/foil-effects';
import type { PackType } from '../card/card.constants';
import { COSMETIC_KINDS, type Cosmetic } from '../cosmetic/cosmetic.constants';
import { CURRENCY_TYPES, type CurrencyType } from '../currency/currency.constants';
import { AvailabilityRule } from './rules/availability.rule';
import { PurchaseLimitRule } from './rules/purchaseLimit.rule';
import { SHOP_CATEGORIES, type ShopCategory } from './shop.constants';

export type ShopReward =
  | {
      type: 'boosterPack';
      packType: PackType;
      quantity: number;
    }
  | {
      type: 'currency';
      currencyType: CurrencyType;
      amount: number;
    }
  | ({ type: 'cosmetic' } & Cosmetic);

export type ShopOffer = {
  sku: string;
  contents: ShopReward[];
  category: ShopCategory;
  name: string;
  description: string;
  // null when the shop shows what is sold instead, like the foil effects and card skins on a card, or the boards
  icon: string | null;

  quantity: {
    min: number;
    max: number;
  };

  price: Array<{
    currency: CurrencyType;
    amount: number;
  }>;

  hot: boolean;
  availability: AvailabilityRule[];
  purchaseLimits: PurchaseLimitRule[];
};

type ShopCatalogEntry<K extends string> = Omit<ShopOffer, 'sku'> & {
  sku: K;
};

const makeFoilEffectOffer = (
  effectId: FoilEffectId,
  description: string,
  { hot = false }: { hot?: boolean } = {}
): ShopCatalogEntry<string> => {
  const sku = `foil_effect_${effectId}`;
  return {
    sku,
    category: SHOP_CATEGORIES.FOIL_EFFECTS,
    name: FOIL_EFFECTS[effectId].name,
    description,
    icon: null,
    hot,
    // Placeholder values, to be tuned before release.
    price: [
      {
        currency: CURRENCY_TYPES.PREMIUM,
        amount: 500
      }
    ],
    quantity: {
      min: 1,
      max: 1
    },
    contents: [{ type: 'cosmetic', kind: COSMETIC_KINDS.FOIL_EFFECT, itemId: effectId }],
    availability: [],
    purchaseLimits: [new PurchaseLimitRule({ type: 'lifetime', max: 1 }, sku)]
  };
};

const makeCardSkinOffer = (
  skinId: CardSkinId,
  description: string,
  { hot = false, price }: { hot?: boolean; price: number }
): ShopCatalogEntry<string> => {
  const sku = `card_skin_${skinId}`;
  return {
    sku,
    category: SHOP_CATEGORIES.CARD_SKINS,
    name: CARD_SKINS[skinId].name,
    description,
    icon: null,
    hot,
    price: [
      {
        currency: CURRENCY_TYPES.PREMIUM,
        amount: price
      }
    ],
    quantity: {
      min: 1,
      max: 1
    },
    contents: [{ type: 'cosmetic', kind: COSMETIC_KINDS.CARD_SKIN, itemId: skinId }],
    availability: [],
    purchaseLimits: [new PurchaseLimitRule({ type: 'lifetime', max: 1 }, sku)]
  };
};

const makeBoardSkinOffer = (
  skinId: BoardSkinId,
  description: string
): ShopCatalogEntry<string> => {
  const sku = `board_skin_${skinId}`;
  return {
    sku,
    category: SHOP_CATEGORIES.BOARDS,
    name: BOARD_SKINS[skinId].name,
    description,
    icon: null,
    hot: false,
    // Placeholder value, to be tuned before release.
    price: [
      {
        currency: CURRENCY_TYPES.PREMIUM,
        amount: 500
      }
    ],
    quantity: {
      min: 1,
      max: 1
    },
    contents: [{ type: 'cosmetic', kind: COSMETIC_KINDS.BOARD_SKIN, itemId: skinId }],
    availability: [],
    purchaseLimits: [new PurchaseLimitRule({ type: 'lifetime', max: 1 }, sku)]
  };
};

export const shopCatalog: ShopCatalogEntry<string>[] = [
  {
    sku: 'core_booster_pack_1',
    category: SHOP_CATEGORIES.BOOSTER_PACKS,
    name: 'Core Booster Pack X1',
    description: '1 Core Standard Booster Pack.',
    icon: 'core_booster_pack_1_icon',
    hot: false,
    price: [
      {
        currency: CURRENCY_TYPES.GOLD,
        amount: 100
      },
      {
        currency: CURRENCY_TYPES.PREMIUM,
        amount: 100
      }
    ],
    quantity: {
      min: 1,
      max: 10
    },
    contents: [
      {
        type: 'boosterPack',
        packType: 'CORE_STANDARD',
        quantity: 1
      }
    ],
    availability: [],
    purchaseLimits: []
  },
  {
    sku: 'core_booster_pack_10',
    category: SHOP_CATEGORIES.BOOSTER_PACKS,
    name: 'Core Booster Pack X10',
    description: 'Contains 10 Core Standard Booster Packs.',
    icon: 'core_booster_pack_10_icon',
    hot: false,
    price: [
      {
        currency: CURRENCY_TYPES.PREMIUM,
        amount: 950
      }
    ],
    quantity: {
      min: 1,
      max: 1
    },
    contents: [
      {
        type: 'boosterPack',
        packType: 'CORE_STANDARD',
        quantity: 10
      }
    ],
    availability: [],
    purchaseLimits: []
  },
  {
    sku: 'alpha_welcome_bundle',
    category: SHOP_CATEGORIES.BUNDLES,
    name: 'Welcome Bundle',
    description: 'Contains 20 Core Standard Booster Packs and 3000 Crafting Shards.',
    icon: 'alpha_welcome_bundle_icon',
    hot: true,
    price: [
      {
        currency: CURRENCY_TYPES.GOLD,
        amount: 0
      }
    ],
    quantity: {
      min: 1,
      max: 1
    },
    contents: [
      {
        type: 'boosterPack',
        packType: 'CORE_STANDARD',
        quantity: 20
      },
      {
        type: 'currency',
        currencyType: CURRENCY_TYPES.CRAFTING_SHARDS,
        amount: 3000
      }
    ],
    availability: [],
    purchaseLimits: [
      new PurchaseLimitRule({ type: 'lifetime', max: 1 }, 'alpha_welcome_bundle')
    ]
  },
  {
    sku: 'new_year_2027_bundle',
    category: SHOP_CATEGORIES.BUNDLES,
    name: 'Happy New Year Bundle',
    description: '2,500 Gems and 5,000 Crafting Shards. Until January 31.',
    icon: 'new_year_2027_bundle_icon',
    hot: true,
    price: [
      {
        currency: CURRENCY_TYPES.GOLD,
        amount: 0
      }
    ],
    quantity: {
      min: 1,
      max: 1
    },
    contents: [
      {
        type: 'currency',
        currencyType: CURRENCY_TYPES.PREMIUM,
        amount: 2500
      },
      {
        type: 'currency',
        currencyType: CURRENCY_TYPES.CRAFTING_SHARDS,
        amount: 5000
      }
    ],
    availability: [
      new AvailabilityRule({
        type: 'dateRange',
        startDate: '2027-01-01T00:00:00.000Z',
        endDate: '2027-01-31T23:59:59.999Z'
      })
    ],
    purchaseLimits: [
      new PurchaseLimitRule({ type: 'lifetime', max: 1 }, 'new_year_2027_bundle')
    ]
  },
  makeFoilEffectOffer(
    'singularity',
    'A black hole opens behind the card and wraps it in a blazing ring.',
    { hot: true }
  ),
  makeFoilEffectOffer(
    'storm',
    'Rainbow lightning circles the card and strikes its frame.'
  ),
  makeFoilEffectOffer('blaze', 'The card burns with flames of its own colors.'),
  makeFoilEffectOffer('diamond', 'A wall of cut diamonds sparkles behind the card.'),
  makeCardSkinOffer('hollow-tree', '', { price: 500 }),
  makeCardSkinOffer('crimson-battleground', '', { price: 500 }),
  makeBoardSkinOffer(
    'bastion',
    'A broken shield and a fallen sword on the stones of a fortress.'
  ),
  makeBoardSkinOffer(
    'temple',
    'A burning phoenix and a war fan among the blades of a temple.'
  ),
  makeBoardSkinOffer(
    'ruins',
    'A shattered sun disc and a jackal mask, half buried in the sand.'
  ),
  makeBoardSkinOffer('wastes', 'A horned skull and a dark crystal, among the thorns.'),
  makeBoardSkinOffer('hatchery', 'Eggs about to hatch, between cracks full of lava.'),
  makeBoardSkinOffer('icefield', 'A silver crown and a broken shield on a frozen lake.')
];
