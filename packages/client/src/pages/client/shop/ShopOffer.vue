<script setup lang="ts">
import {
  COSMETIC_KINDS,
  CURRENCY_TYPES,
  premiumMonetaryValue,
  type CurrencyType,
  type GetCatalogByCategoryOutput,
  type PremiumPack
} from '@game/api';
import { assets } from '@/assets';
import { match } from 'ts-pattern';
const { offer, gemReferencePack } = defineProps<{
  offer: GetCatalogByCategoryOutput['items'][number];
  // null while gem packs are loading, or when they aren't sold
  gemReferencePack: PremiumPack | null;
}>();
import GoldIcon from '@/player/components/GodlIcon.vue';
import CraftignShardIcon from '@/player/components/CraftingShardIcon.vue';
import PremiumGemIcon from '@/player/components/PremiumGemIcon.vue';
import UiModal from '@/ui/components/UiModal.vue';
import { formatPrice, useShopPurchase } from './useShop';
import FancyButton from '@/ui/components/FancyButton.vue';
import { useMe } from '@/auth/composables/useMe';
import { useToast } from '@/ui/composables/useToast';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import BlueprintSmallCard from '@/card/components/BlueprintSmallCard.vue';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';

const icon = computed(() => assets[`shop/${offer.icon}`]?.path);

// foil effects are shown on a card rather than with an icon
const foilEffectId = computed(() => {
  const cosmetic = offer.contents.find(item => item.type === 'cosmetic');
  return cosmetic?.kind === COSMETIC_KINDS.FOIL_EFFECT
    ? cosmetic.itemId
    : undefined;
});
const showcase = computed(
  () => foilEffectId.value && FOIL_EFFECT_DISPLAY[foilEffectId.value].showcase
);

const getCurrencyComponent = (currency: CurrencyType) => {
  return match(currency)
    .with(CURRENCY_TYPES.GOLD, () => GoldIcon)
    .with(CURRENCY_TYPES.CRAFTING_SHARDS, () => CraftignShardIcon)
    .with(CURRENCY_TYPES.PREMIUM, () => PremiumGemIcon)
    .exhaustive();
};

// the other currencies can't be bought, so they have no real money value
const getRealPrice = (amount: number, currency: CurrencyType) => {
  if (currency !== CURRENCY_TYPES.PREMIUM || !gemReferencePack) return null;
  return `${formatPrice(premiumMonetaryValue(amount, gemReferencePack))}`;
};

const isDetailsModalOpened = ref(false);
const { add: addToast } = useToast();
const { mutate: purchase, isLoading: isPurchasing } = useShopPurchase(() => {
  isDetailsModalOpened.value = false;
  addToast({
    title: 'Purchase Successful',
    variant: 'success'
  });
});

const quantity = ref(offer.quantity.min);
const currency = ref(offer.price[0].currency);

const { data: me } = useMe();

const selectedPrice = computed(
  () =>
    offer.price.find(price => price.currency === currency.value)?.amount ?? 0
);

const currentBalance = computed(() => {
  if (!me.value) return 0;

  return match(currency.value)
    .with(CURRENCY_TYPES.GOLD, () => me.value.wallet.gold)
    .with(CURRENCY_TYPES.CRAFTING_SHARDS, () => me.value.wallet.craftingShards)
    .with(CURRENCY_TYPES.PREMIUM, () => me.value.wallet.premium)
    .exhaustive();
});

const totalPrice = computed(() => selectedPrice.value * quantity.value);
const remainingBalance = computed(
  () => currentBalance.value - totalPrice.value
);
const hasQuantitySelector = computed(
  () => offer.quantity.max > offer.quantity.min
);
const canPurchase = computed(
  () =>
    offer.canPurchase &&
    quantity.value >= offer.quantity.min &&
    quantity.value <= offer.quantity.max &&
    totalPrice.value <= currentBalance.value
);

const normalizeQuantity = () => {
  const parsedQuantity = Number(quantity.value);

  quantity.value = Math.min(
    offer.quantity.max,
    Math.max(
      offer.quantity.min,
      Number.isFinite(parsedQuantity)
        ? Math.trunc(parsedQuantity)
        : offer.quantity.min
    )
  );
};

const isFree = computed(() => offer.price.every(price => price.amount === 0));
</script>

<template>
  <button
    class="offer-card surface-transparent"
    :class="{ unavailable: !offer.canPurchase }"
    @click="isDetailsModalOpened = true"
  >
    <div class="hot" v-if="offer.hot">Hot!</div>
    <BlueprintSmallCard
      v-if="showcase"
      class="foil-preview"
      :blueprint="showcase"
      :foil-effect-id="foilEffectId"
      is-foil
    />
    <img v-else-if="icon" :src="icon" :alt="offer.name" class="icon" />

    <div class="name">{{ offer.name }}</div>

    <p class="description">{{ offer.description }}</p>

    <div class="prices">
      <div v-if="isFree" class="free">Free</div>

      <template v-else>
        <div v-for="price in offer.price" :key="price.currency" class="price">
          <component
            :is="getCurrencyComponent(price.currency)"
            class="currency-icon"
          />
          {{ price.amount }}
          <span
            v-if="getRealPrice(price.amount, price.currency)"
            class="real-price"
          >
            {{ getRealPrice(price.amount, price.currency) }}
          </span>
        </div>
      </template>
    </div>
  </button>
  <UiModal
    v-if="me"
    v-model:is-opened="isDetailsModalOpened"
    :title="offer.name"
    description="Details about the offer"
  >
    <div class="purchase-modal surface">
      <div v-if="showcase" class="foil-previews">
        <BlueprintCard
          :blueprint="showcase"
          :foil-effect-id="foilEffectId"
          is-foil
          show-stats
        />
        <BlueprintSmallCard
          :blueprint="showcase"
          :foil-effect-id="foilEffectId"
          is-foil
          show-stats
        />
      </div>
      <div class="offer-details">
        <img v-if="icon" :src="icon" :alt="offer.name" class="modal-icon" />
        <div>
          <h2>{{ offer.name }}</h2>
          <p>{{ offer.description }}</p>
        </div>
      </div>

      <label v-if="offer.price.length > 1" class="field">
        <span>Pay with</span>
        <select v-model="currency">
          <option
            v-for="price in offer.price"
            :key="price.currency"
            :value="price.currency"
          >
            {{ price.currency }}
          </option>
        </select>
      </label>

      <div class="summary">
        <div class="summary-row">
          <span>Price per unit</span>
          <span class="currency-value">
            <span
              v-if="getRealPrice(selectedPrice, currency)"
              class="real-price"
            >
              {{ getRealPrice(selectedPrice, currency) }}
            </span>
            {{ selectedPrice }}
            <component
              :is="getCurrencyComponent(currency)"
              class="currency-icon"
            />
          </span>
        </div>
        <div v-if="hasQuantitySelector" class="summary-row quantity-row">
          <label for="offer-quantity">
            Quantity (max: {{ offer.quantity.max }})
          </label>
          <input
            id="offer-quantity"
            v-model.number="quantity"
            type="number"
            :min="offer.quantity.min"
            :max="offer.quantity.max"
            @input="normalizeQuantity"
          />
        </div>
        <div class="summary-row">
          <span>Current balance</span>
          <span class="currency-value">
            {{ currentBalance }}
            <component
              :is="getCurrencyComponent(currency)"
              class="currency-icon"
            />
          </span>
        </div>
        <div class="summary-row total-row">
          <span>Total deducted</span>
          <span class="currency-value">
            <span v-if="getRealPrice(totalPrice, currency)" class="real-price">
              {{ getRealPrice(totalPrice, currency) }}
            </span>
            {{ totalPrice }}
            <component
              :is="getCurrencyComponent(currency)"
              class="currency-icon"
            />
          </span>
        </div>
        <div class="summary-row" :class="{ negative: remainingBalance < 0 }">
          <span>Remaining balance</span>
          <span class="currency-value">
            {{ remainingBalance }}
            <component
              :is="getCurrencyComponent(currency)"
              class="currency-icon"
            />
          </span>
        </div>
        <p v-if="remainingBalance < 0" class="error-message">
          You do not have enough currency for this purchase.
        </p>
      </div>

      <FancyButton
        :loading="isPurchasing"
        :disabled="!canPurchase"
        text="Purchase"
        @click="
          purchase({
            sku: offer.sku,
            quantity,
            currencyType: currency
          })
        "
      />
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.offer-card {
  width: 260px;
  aspect-ratio: 3/4;
  display: flex;
  flex-direction: column;
  justify-content: center;
  --pixel-scale: 1;
  -webkit-text-stroke: 3px black;
  paint-order: stroke fill;
  background: linear-gradient(to top, #0004, transparent);
  border-radius: var(--size-2);
  position: relative;
  &:hover {
    box-shadow: 0 0 10px #fff8;
  }
  .hot {
    position: absolute;
    top: calc(-1 * var(--size-2));
    right: var(--size-2);
    background: var(--red-8);
    color: var(--text-1);
    padding: 0 var(--size-2);
    border-radius: var(--size-1);
    font-weight: var(--font-weight-7);
    font-size: var(--font-size-3);
    z-index: 1;
  }
}

.unavailable {
  &::after {
    content: 'You have already purchased this item.';
    position: absolute;
    inset: 0;
    backdrop-filter: grayscale(1);
    display: grid;
    place-items: center;
    padding: var(--size-2);
    font-size: var(--font-size-2);
    background: #0008;
  }
}

.icon {
  width: calc(107px * var(--pixel-scale));
  height: calc(108px * var(--pixel-scale));
  object-fit: contain;
  image-rendering: pixelated;
  filter: drop-shadow(0 8px 12px hsl(0 0% 0% / 0.55));
  transition: transform 0.25s ease;
  margin-inline: auto;
}

.foil-preview {
  --pixel-scale: 2;
  margin-inline: auto;
  margin-block: var(--size-4);
}

.foil-previews {
  --pixel-scale: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--size-8);
  padding: var(--size-5);
}

.name {
  margin-block-start: var(--size-2);
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
}

.description {
  opacity: 0.6;
  font-size: var(--font-size-0);
  text-align: left;
}

.prices {
  margin-block-start: auto;
  display: flex;
  justify-content: center;
  gap: var(--size-2);

  &:has(> div:nth-of-type(2)) {
    justify-content: space-between;
  }
}

.price {
  display: flex;
  align-items: center;
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
}

.real-price {
  margin-inline: var(--size-1);
  font-size: 0.6em;
  font-weight: var(--font-weight-4);
  white-space: nowrap;
  align-self: start;
  opacity: 0.6;
}

.purchase-modal {
  display: grid;
  gap: var(--size-4);
  min-width: min(440px, 80vw);
}

.offer-details {
  display: flex;
  align-items: center;
  gap: var(--size-4);
}

.modal-icon {
  width: 96px;
  height: 96px;
  object-fit: contain;
  image-rendering: pixelated;
}

.offer-details h2,
.offer-details p {
  margin: 0;
}

.offer-details p {
  margin-block-start: var(--size-2);
  color: var(--text-2);
}

.field,
.quantity-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--size-3);
}

.field select,
.quantity-row input {
  min-width: 120px;
  padding: var(--size-2);
  border: 1px solid var(--surface-4);
  background: var(--surface-1);
  color: var(--text-1);
}

.summary {
  display: grid;
  gap: var(--size-2);
  padding: var(--size-4);
  background: var(--surface-3);
}

.summary-row {
  display: flex;
  justify-content: space-between;
  gap: var(--size-4);
}

.currency-value {
  display: inline-flex;
  align-items: center;
  gap: var(--size-1);
  font-weight: var(--font-weight-6);
}

.currency-icon {
  width: 1.25em;
  height: 1.25em;
}

.total-row {
  padding-block-start: var(--size-2);
  border-block-start: 1px solid var(--surface-4);
  font-weight: var(--font-weight-7);
}

.negative,
.error-message {
  color: var(--red-6);
}

.error-message {
  margin: var(--size-2) 0 0;
}

.free {
  font-size: var(--font-size-4);
  font-weight: var(--font-weight-7);
}
</style>
