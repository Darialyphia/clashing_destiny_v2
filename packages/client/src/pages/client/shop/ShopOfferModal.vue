<script setup lang="ts">
import { COSMETIC_KINDS, CURRENCY_TYPES, type CurrencyType } from '@game/api';
import { match } from 'ts-pattern';
import { assets } from '@/assets';
import { useMe } from '@/auth/composables/useMe';
import { useToast } from '@/ui/composables/useToast';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import { getErrorMessage } from '@/utils/formatters';
import FancyButton from '@/ui/components/FancyButton.vue';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import BlueprintSmallCard from '@/card/components/BlueprintSmallCard.vue';
import { getFoilPreviewCards } from '@/card/foil-effect-display';
import { getCardSkinPreviews } from '@/card/card-skin-display';
import { FOIL_EFFECTS } from '@game/engine/src/card/foil-effects';
import { CARD_SKINS } from '@game/engine/src/card/card-skins';
import ShopCheckout from './ShopCheckout.vue';
import ShopCurrencyIcon from './ShopCurrencyIcon.vue';
import ShopPrice from './ShopPrice.vue';
import ShopRibbon from './ShopRibbon.vue';
import {
  formatAmount,
  formatPrice,
  getBoosterArt,
  getBoosterPackCount,
  getCurrencyName,
  getOfferAccent,
  getOfferContents,
  getPackBonus,
  getPackForShortfall,
  getPackImage,
  getRealPrice,
  useBuyPremiumPack,
  useShopContext,
  useShopPurchase,
  type CatalogOffer
} from './useShop';

const isOpened = defineModel<boolean>('isOpened', { required: true });
const { offer, savings = 0 } = defineProps<{
  offer: CatalogOffer;
  savings?: number;
}>();

const { packs, isPremiumCurrencyEnabled, gemReferencePack, showGems } =
  useShopContext();
const { data: me } = useMe();

const balanceOf = (currency: CurrencyType) => {
  if (!me.value) return 0;
  return match(currency)
    .with(CURRENCY_TYPES.GOLD, () => me.value.wallet.gold)
    .with(CURRENCY_TYPES.CRAFTING_SHARDS, () => me.value.wallet.craftingShards)
    .with(CURRENCY_TYPES.PREMIUM, () => me.value.wallet.premium)
    .exhaustive();
};

const quantity = ref(offer.quantity.min);
// the first currency the player can pay with, so the button isn't disabled for nothing
const defaultCurrency = () =>
  (
    offer.price.find(price => balanceOf(price.currency) >= price.amount) ??
    offer.price[0]
  ).currency;
const currency = ref<CurrencyType>(defaultCurrency());
// what was just bought, shown until the modal closes
const purchased = ref<{ quantity: number } | null>(null);

// a foil effect or a card skin can be tried on other cards than its showcase
const previewIndex = ref(0);

watch(isOpened, opened => {
  if (!opened) return;
  purchased.value = null;
  quantity.value = offer.quantity.min;
  currency.value = defaultCurrency();
  previewIndex.value = 0;
});

const accent = computed(() => getOfferAccent(offer));
const isFree = computed(() => offer.price.every(price => price.amount === 0));
const isCosmetic = computed(() =>
  offer.contents.some(reward => reward.type === 'cosmetic')
);

const unitPrice = computed(
  () =>
    offer.price.find(price => price.currency === currency.value)?.amount ?? 0
);
const total = computed(() => unitPrice.value * quantity.value);
const balance = computed(() => balanceOf(currency.value));
const remaining = computed(() => balance.value - total.value);
const shortfall = computed(() => Math.max(0, -remaining.value));
const realPrice = (amount: number) =>
  getRealPrice(amount, currency.value, gemReferencePack.value);

const hasQuantitySelector = computed(
  () => offer.quantity.max > offer.quantity.min
);
const maxQuantity = computed(() => {
  if (unitPrice.value === 0) return offer.quantity.max;
  return Math.min(
    offer.quantity.max,
    Math.max(offer.quantity.min, Math.floor(balance.value / unitPrice.value))
  );
});
const stepSound = useSoundEffect('sfx_ui_select', {
  throttle: 40,
  volume: 0.6
});
const setQuantity = (value: number) => {
  const next = Math.min(
    offer.quantity.max,
    Math.max(offer.quantity.min, value)
  );
  if (next === quantity.value) return;
  quantity.value = next;
  stepSound.value?.play();
};
const selectCurrency = (next: CurrencyType) => {
  if (next === currency.value) return;
  currency.value = next;
  stepSound.value?.play();
};

const canPurchase = computed(
  () => offer.canPurchase && !purchased.value && shortfall.value === 0
);

const ctaText = computed(() => {
  if (!offer.canPurchase) return isCosmetic.value ? 'Owned' : 'Purchased';
  if (isFree.value) return 'Claim for free';
  return `Buy for ${formatAmount(total.value)}`;
});

// --- showcase ---
const icon = computed(() =>
  offer.icon ? assets[`shop/${offer.icon}`]?.path : undefined
);
const foilEffectId = computed(() => {
  const cosmetic = offer.contents.find(reward => reward.type === 'cosmetic');
  return cosmetic?.kind === COSMETIC_KINDS.FOIL_EFFECT
    ? cosmetic.itemId
    : undefined;
});
const foilPreviews = computed(() =>
  foilEffectId.value ? getFoilPreviewCards(foilEffectId.value) : []
);
const foilShowcase = computed(() => foilPreviews.value[previewIndex.value]);
const cardSkinId = computed(() => {
  const cosmetic = offer.contents.find(reward => reward.type === 'cosmetic');
  return cosmetic?.kind === COSMETIC_KINDS.CARD_SKIN
    ? cosmetic.itemId
    : undefined;
});
const skinPreviews = computed(() =>
  cardSkinId.value ? getCardSkinPreviews(cardSkinId.value) : []
);
const skinShowcase = computed(() => skinPreviews.value[previewIndex.value]);
const previewCount = computed(
  () => foilPreviews.value.length || skinPreviews.value.length
);
// a new card lights up with a surge of its foil
const showPreview = (step: number) => {
  const count = previewCount.value;
  previewIndex.value = (previewIndex.value + step + count) % count;
  stepSound.value?.play();
};
// offers of booster packs only show the pack itself, stacked as high as what is bought
const boosterArt = computed(() => getBoosterArt(offer, assets)?.path);
const packCount = computed(() => getBoosterPackCount(offer) * quantity.value);
const stackLayers = computed(() => Math.min(3, packCount.value));

// --- what the purchase gives ---
const contents = computed(() => getOfferContents(offer, quantity.value));

// --- running short of gems: offer the pack that covers it ---
const suggestedPack = computed(() => {
  if (
    currency.value !== CURRENCY_TYPES.PREMIUM ||
    shortfall.value === 0 ||
    !isPremiumCurrencyEnabled.value
  )
    return null;
  return getPackForShortfall(packs.value, shortfall.value);
});
const { add: addToast } = useToast();
const isRedirecting = ref(false);
const { mutate: createCheckout } = useBuyPremiumPack(error => {
  isRedirecting.value = false;
  addToast({
    title: 'Could not start the purchase',
    description: getErrorMessage(error),
    variant: 'error'
  });
});
const buySuggestedPack = () => {
  if (!suggestedPack.value) return;
  isRedirecting.value = true;
  // on success the page navigates to the checkout, so the loading state is left on
  createCheckout({ priceId: suggestedPack.value.priceId });
};
const goToGems = () => {
  isOpened.value = false;
  showGems();
};

// --- purchase ---
const successSound = useSoundEffect('sfx_victory_reward');
const { mutate: purchase, isLoading: isPurchasing } = useShopPurchase(
  () => {
    purchased.value = { quantity: quantity.value };
    successSound.value?.play();
  },
  error => {
    addToast({
      title: 'Purchase failed',
      description: getErrorMessage(error),
      variant: 'error'
    });
  }
);
const buy = () => {
  if (!canPurchase.value) return;
  purchase({
    sku: offer.sku,
    quantity: quantity.value,
    currencyType: currency.value
  });
};

const successMessage = computed(() => {
  if (packCount.value > 0) {
    return packCount.value > 1
      ? `${packCount.value} booster packs are waiting for you.`
      : 'Your booster pack is waiting for you.';
  }
  if (foilEffectId.value) {
    return `${FOIL_EFFECTS[foilEffectId.value].name} is yours. Pick it for your foil cards in a deck's cosmetics.`;
  }
  if (cardSkinId.value) {
    return `${CARD_SKINS[cardSkinId.value].name} is yours. Pick it for the cards of a deck in its cosmetics.`;
  }
  return 'It has been added to your account.';
});
</script>

<template>
  <ShopCheckout
    v-model:is-opened="isOpened"
    :title="offer.name"
    :accent="accent"
    :celebrating="!!purchased"
  >
    <template #ribbons>
      <template v-if="!purchased && offer.canPurchase">
        <ShopRibbon v-if="offer.hot" color="red">Hot!</ShopRibbon>
        <ShopRibbon v-if="savings" color="green">
          Save {{ savings }}%
        </ShopRibbon>
      </template>
    </template>

    <template #showcase>
      <div
        v-if="boosterArt"
        class="pack-stack"
        :style="{ '--layers': stackLayers }"
      >
        <img
          v-for="layer in stackLayers"
          :key="layer"
          :src="boosterArt"
          alt=""
          class="pack"
          :class="`layer-${stackLayers - layer}`"
        />
        <span
          v-if="packCount > 1"
          :key="packCount"
          class="pack-count dual-text"
          :data-text="`×${packCount}`"
        >
          ×{{ packCount }}
        </span>
      </div>
      <div v-else-if="foilShowcase" class="foil-showcase">
        <BlueprintCard
          :key="foilShowcase.id"
          :blueprint="foilShowcase"
          :foil-effect-id="foilEffectId"
          is-foil
          is-tilt-enabled
        />
        <BlueprintSmallCard
          :key="`small-${foilShowcase.id}`"
          class="foil-small"
          :blueprint="foilShowcase"
          :foil-effect-id="foilEffectId"
          is-foil
        />
      </div>
      <div v-else-if="skinShowcase" class="foil-showcase">
        <BlueprintCard
          :key="`${skinShowcase.blueprint.id}-${skinShowcase.isFoil}`"
          :blueprint="skinShowcase.blueprint"
          :card-skin-id="cardSkinId"
          :is-foil="skinShowcase.isFoil"
          is-tilt-enabled
        />
        <BlueprintSmallCard
          :key="`small-${skinShowcase.blueprint.id}-${skinShowcase.isFoil}`"
          class="foil-small"
          :blueprint="skinShowcase.blueprint"
          :card-skin-id="cardSkinId"
          :is-foil="skinShowcase.isFoil"
        />
      </div>
      <img v-else-if="icon" :src="icon" alt="" class="showcase-icon" />
    </template>

    <template v-if="previewCount > 1" #showcase-controls>
      <button
        type="button"
        class="preview-arrow"
        aria-label="Try it on the previous card"
        @click="showPreview(-1)"
      >
        <span class="i-mdi-chevron-left" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="preview-arrow"
        aria-label="Try it on the next card"
        @click="showPreview(1)"
      >
        <span class="i-mdi-chevron-right" aria-hidden="true" />
      </button>
    </template>

    <!-- purchase done -->
    <div v-if="purchased" class="success">
      <span class="eyebrow">Purchase complete</span>
      <h2 class="title dual-text" data-text="It's yours!">It's yours!</h2>
      <p class="description">{{ successMessage }}</p>

      <ul class="contents">
        <li v-for="line in contents" :key="line.key" class="content-line">
          <ShopCurrencyIcon
            v-if="line.currency"
            :currency="line.currency"
            class="content-icon"
          />
          <span v-else :class="line.icon" class="content-icon glyph" />
          <span v-if="line.quantity !== null" class="content-quantity">
            {{ formatAmount(line.quantity) }}
          </span>
          <span>{{ line.label }}</span>
        </li>
      </ul>
    </div>

    <!-- checkout -->
    <template v-else>
      <header>
        <span class="eyebrow">{{ offer.category.name }}</span>
        <h2 class="title dual-text" :data-text="offer.name">
          {{ offer.name }}
        </h2>
        <p class="description">{{ offer.description }}</p>
      </header>

      <p v-if="!offer.canPurchase" class="owned-note">
        <span class="owned-seal" aria-hidden="true" />
        <span>
          {{ isCosmetic ? 'You own this.' : 'You already bought this.' }}
          <template v-if="foilEffectId">
            Pick it for your foil cards in a deck's cosmetics.
          </template>
          <template v-else-if="cardSkinId">
            Pick it for the cards of a deck in its cosmetics.
          </template>
        </span>
      </p>

      <section class="contents-section" aria-label="Includes">
        <h3 class="section-title">Includes</h3>
        <ul class="contents">
          <li v-for="line in contents" :key="line.key" class="content-line">
            <ShopCurrencyIcon
              v-if="line.currency"
              :currency="line.currency"
              class="content-icon"
            />
            <span v-else :class="line.icon" class="content-icon glyph" />
            <span v-if="line.quantity !== null" class="content-quantity">
              {{ formatAmount(line.quantity) }}
            </span>
            <span>{{ line.label }}</span>
          </li>
        </ul>
      </section>

      <template v-if="offer.canPurchase && !isFree">
        <section v-if="offer.price.length > 1" aria-label="Pay with">
          <h3 class="section-title">Pay with</h3>
          <div class="pay-options" role="radiogroup" aria-label="Pay with">
            <button
              v-for="price in offer.price"
              :key="price.currency"
              type="button"
              role="radio"
              class="pay-option"
              :class="{
                selected: currency === price.currency,
                short: balanceOf(price.currency) < price.amount * quantity
              }"
              :aria-checked="currency === price.currency"
              @click="selectCurrency(price.currency)"
            >
              <ShopCurrencyIcon :currency="price.currency" />
              <span class="pay-option-text">
                <span class="pay-option-name">
                  {{ getCurrencyName(price.currency) }}
                </span>
                <span class="pay-option-balance">
                  You have {{ formatAmount(balanceOf(price.currency)) }}
                </span>
              </span>
            </button>
          </div>
        </section>

        <section v-if="hasQuantitySelector" aria-label="Quantity">
          <h3 class="section-title">Quantity</h3>
          <div class="stepper">
            <button
              type="button"
              class="step"
              aria-label="One less"
              :disabled="quantity <= offer.quantity.min"
              @click="setQuantity(quantity - 1)"
            >
              <span class="i-mdi-minus" />
            </button>
            <output
              class="stepper-value dual-text"
              :data-text="quantity"
              aria-live="polite"
            >
              {{ quantity }}
            </output>
            <button
              type="button"
              class="step"
              aria-label="One more"
              :disabled="quantity >= offer.quantity.max"
              @click="setQuantity(quantity + 1)"
            >
              <span class="i-mdi-plus" />
            </button>
            <button
              type="button"
              class="max-button"
              :disabled="quantity === maxQuantity"
              @click="setQuantity(maxQuantity)"
            >
              Max
            </button>
            <span class="stepper-hint">
              Up to {{ offer.quantity.max }} at once
            </span>
          </div>
        </section>
      </template>

      <dl class="receipt">
        <template v-if="offer.canPurchase && !isFree">
          <div class="receipt-row">
            <dt>Your balance</dt>
            <dd>
              <ShopPrice size="sm" :amount="balance" :currency="currency" />
            </dd>
          </div>
          <div class="receipt-row total">
            <dt>Total</dt>
            <dd>
              <ShopPrice
                :key="total"
                class="total-price"
                size="lg"
                :amount="total"
                :currency="currency"
                :real-price="realPrice(total)"
              />
            </dd>
          </div>
          <div v-if="shortfall === 0" class="receipt-row">
            <dt>After purchase</dt>
            <dd>
              <ShopPrice size="sm" :amount="remaining" :currency="currency" />
            </dd>
          </div>
        </template>
        <div v-else-if="isFree && offer.canPurchase" class="receipt-row total">
          <dt>Total</dt>
          <dd class="free dual-text" data-text="Free">Free</dd>
        </div>
      </dl>
    </template>

    <template #footer>
      <div v-if="purchased" class="actions">
        <FancyButton
          v-if="packCount > 0"
          size="lg"
          text="Open packs"
          :to="{ name: 'Boosters' }"
        />
        <FancyButton
          :variant="packCount > 0 ? 'info' : 'primary'"
          :size="packCount > 0 ? 'md' : 'lg'"
          text="Keep shopping"
          @click="isOpened = false"
        />
      </div>
      <template v-else>
        <div
          v-if="offer.canPurchase && shortfall > 0"
          class="shortfall"
          role="status"
        >
          <p class="shortfall-text">
            <span class="i-mdi-alert-circle-outline" aria-hidden="true" />
            You need
            <ShopPrice size="sm" :amount="shortfall" :currency="currency" />
            more.
          </p>
          <button
            v-if="suggestedPack"
            type="button"
            class="gem-pack-suggestion"
            :disabled="isRedirecting"
            :aria-busy="isRedirecting"
            @click="buySuggestedPack"
          >
            <img
              :src="getPackImage(suggestedPack, assets) ?? undefined"
              alt=""
              class="suggestion-art"
            />
            <span class="suggestion-text">
              <span class="suggestion-name">{{ suggestedPack.name }}</span>
              <span
                v-if="getPackBonus(suggestedPack, gemReferencePack)"
                class="suggestion-bonus"
              >
                +{{ getPackBonus(suggestedPack, gemReferencePack) }}% gems
              </span>
            </span>
            <span class="suggestion-price">
              {{
                isRedirecting
                  ? 'Redirecting...'
                  : `Buy for ${formatPrice(suggestedPack)}`
              }}
            </span>
          </button>
          <button
            v-if="
              isPremiumCurrencyEnabled && currency === CURRENCY_TYPES.PREMIUM
            "
            type="button"
            class="all-packs-link"
            @click="goToGems"
          >
            See all gem packs
          </button>
        </div>
        <div class="cta">
          <FancyButton
            size="lg"
            :text="ctaText"
            :is-loading="isPurchasing"
            :disabled="!canPurchase"
            class="buy-button"
            @click="buy"
          >
            <template v-if="offer.canPurchase && !isFree" #right>
              <ShopCurrencyIcon :currency="currency" />
            </template>
          </FancyButton>
        </div>
      </template>
    </template>
  </ShopCheckout>
</template>

<style scoped lang="postcss">
.buy-button {
  @screen lt-md {
    width: 100%;
    font-size: var(--font-size-4);
  }
}

.pack-stack {
  --art-scale: 2;
  position: relative;
  display: grid;
  place-items: center;
  @screen lt-md {
    --art-scale: 1;
  }
}

.pack {
  grid-area: 1 / 1;
  width: calc(190px * var(--art-scale));
  height: calc(196px * var(--art-scale));
  image-rendering: pixelated;
  filter: drop-shadow(0 12px 16px #000c);
  transition:
    translate 0.4s var(--ease-spring-3),
    filter 0.4s var(--ease-2);
  &.layer-1 {
    translate: calc(-12px * var(--art-scale)) calc(-7px * var(--art-scale));
    filter: brightness(0.7) drop-shadow(0 12px 16px #000c);
  }
  &.layer-2 {
    translate: calc(12px * var(--art-scale)) calc(-13px * var(--art-scale));
    filter: brightness(0.5) drop-shadow(0 12px 16px #000c);
  }
  @starting-style {
    translate: 0 0;
  }
}

.pack-count {
  position: absolute;
  right: calc(-10px * var(--art-scale));
  bottom: calc(-4px * var(--art-scale));
  z-index: 1;
  font-family: 'Lato', sans-serif;
  font-size: calc(2.25rem * var(--art-scale));
  font-weight: var(--font-weight-9);
  line-height: 1;
  --dual-text-stroke: 7px;
  --top-color: #fffbe0;
  --bottom-color: #f2c45a;
  rotate: -8deg;
  animation: count-pop 0.35s var(--ease-spring-4);
}

.foil-showcase {
  --pixel-scale: 2;
  position: relative;
  display: grid;
  place-items: center;
  @screen lt-md {
    --pixel-scale: 1;
  }
}

.preview-arrow {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 2px solid color-mix(in srgb, var(--accent) 60%, transparent);
  border-radius: 50%;
  background: #0009;
  color: color-mix(in srgb, var(--accent) 50%, white);
  font-size: var(--font-size-5);
  pointer-events: auto;
  box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 35%, transparent);
  transition:
    scale 0.2s var(--ease-spring-3),
    box-shadow 0.2s var(--ease-2),
    background 0.2s var(--ease-2);
  &:hover,
  &:focus-visible {
    scale: 1.12;
    background: #000c;
    box-shadow: 0 0 20px var(--accent);
  }
  &:active {
    scale: 0.94;
  }
  @screen lt-md {
    width: 36px;
    height: 36px;
    font-size: var(--font-size-3);
  }
}

.foil-small {
  --pixel-scale: 1;
  position: absolute;
  right: -48px;
  bottom: -24px;
  rotate: 6deg;
  filter: drop-shadow(0 8px 12px #000c);
}

.showcase-icon {
  --art-scale: 3;
  width: calc(107px * var(--art-scale));
  height: calc(108px * var(--art-scale));
  image-rendering: pixelated;
  filter: drop-shadow(0 14px 20px #000c);
  @screen lt-md {
    --art-scale: 2;
  }
}

.owned-note {
  display: flex;
  align-items: center;
  gap: var(--size-3);
  margin: 0;
  padding: var(--size-2) var(--size-3);
  border: 1px solid hsl(140 60% 55% / 0.35);
  background: hsl(140 60% 30% / 0.15);
  color: hsl(140 60% 82%);
  font-weight: var(--font-weight-6);
}

.owned-seal {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  background: url('@/assets/shop/owned-seal.png') center / contain no-repeat;
  image-rendering: pixelated;
}

.total-price {
  animation: count-pop 0.3s var(--ease-spring-3);
}

@keyframes count-pop {
  from {
    scale: 1.6;
    opacity: 0;
  }
}
</style>
