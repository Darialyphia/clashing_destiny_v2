<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import type { PremiumPack } from '@game/api';
import { clamp } from '@game/shared';
import { assets } from '@/assets';
import type {
  OfferPrice,
  useOfferPurchase
} from '@/client-v2/composables/useOfferPurchase';
import { usePlay } from '@/client-v2/composables/usePlay';
import {
  formatPrice,
  getRealPrice,
  useBuyPremiumPack
} from '@/pages/client/shop/useShop';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import type { ShopItem } from './useShopItems';

/** What the item costs, and what can be done with it once it is bought. */
const { item, purchase, isBusy, gemReference, suggestedGems, unopenedCount } =
  defineProps<{
    item: ShopItem;
    purchase: ReturnType<typeof useOfferPurchase>;
    isBusy: boolean;
    /** gives the value in money of a price in gems */
    gemReference: PremiumPack | null;
    /** covers what the player lacks */
    suggestedGems: PremiumPack | null;
    unopenedCount: number;
  }>();
const quantity = defineModel<number>('quantity', { required: true });
const emit = defineEmits<{
  buy: [price: OfferPrice];
  seeGems: [PremiumPack];
}>();

const { prices, confirming } = purchase;
/** neither currency is enough */
const shortfall = computed(() =>
  prices.value.length && prices.value.every(price => price.shortfall)
    ? (prices.value.find(price => suggestedGems && price.name === 'gems') ??
      prices.value[0])
    : null
);
const range = computed(() => item.offer?.quantity ?? { min: 1, max: 1 });
const setQuantity = (value: number) => {
  quantity.value = clamp(value, range.value.min, range.value.max);
};

// --- gems are paid on a page of Stripe, that comes back to the shop
const { add: addToast } = useToast();
const isLeaving = ref(false);
const { mutate: createCheckout } = useBuyPremiumPack(error => {
  isLeaving.value = false;
  addToast({
    title: 'The payment page could not be opened',
    description: getErrorMessage(error),
    variant: 'error'
  });
});
const buyGems = ({ priceId }: PremiumPack) => {
  isLeaving.value = true;
  void createCheckout({ priceId });
};
// the back button of the browser can bring the page back as it was left
useEventListener(window, 'pageshow', event => {
  if (event.persisted) isLeaving.value = false;
});

// --- what was bought goes on the deck Play starts with
const { deck } = usePlay();
const deckLink = computed(() => {
  const { cardSkinId, boardSkinId, foilEffectId } = item;
  const look =
    (cardSkinId && { skin: cardSkinId }) ||
    (boardSkinId && { board: boardSkinId }) ||
    (foilEffectId && { foil: foilEffectId });
  if (!deck.value || !look) return null;
  return {
    name: 'ClientV2Collection' as const,
    query: {
      look: deck.value.id,
      ...look
    }
  };
});
</script>

<template>
  <section class="checkout" data-in :aria-label="item.name">
    <h2>{{ item.name }}</h2>

    <div v-if="range.max > range.min" class="quantity">
      <button
        class="btn px-cut"
        aria-label="One less"
        :disabled="isBusy || quantity <= range.min"
        @click="setQuantity(quantity - 1)"
      >
        <span class="i-mdi-minus" />
      </button>
      <output aria-live="polite">{{ quantity }}</output>
      <button
        class="btn px-cut"
        aria-label="One more"
        :disabled="isBusy || quantity >= range.max"
        @click="setQuantity(quantity + 1)"
      >
        <span class="i-mdi-plus" />
      </button>
      <button
        class="btn px-cut"
        :disabled="isBusy || quantity >= range.max"
        @click="setQuantity(range.max)"
      >
        Max
      </button>
    </div>

    <p v-if="item.boardSkinId" class="note">
      {{ item.description }}
      <br />
      It covers your side of the board. Your opponent sees it too.
    </p>
    <p v-if="item.gemPack" class="note">
      You pay on a secure page, then come back here.
    </p>
    <p v-else-if="shortfall && !item.isOwned" class="note">
      You need {{ shortfall.shortfall.toLocaleString('en') }} more
      {{ shortfall.name }}.
      <button
        v-if="suggestedGems"
        class="link"
        @click="emit('seeGems', suggestedGems)"
      >
        Get {{ suggestedGems.premiumAmount.toLocaleString('en') }} gems
      </button>
    </p>

    <div class="prices">
      <button
        v-if="item.gemPack"
        class="price is-gems px-cut"
        :disabled="isLeaving"
        @click="buyGems(item.gemPack)"
      >
        <template v-if="isLeaving">Opening the payment page…</template>
        <template v-else>Buy for {{ formatPrice(item.gemPack) }}</template>
      </button>
      <template v-else-if="item.isOwned && !isBusy">
        <RouterLink
          v-if="deckLink"
          class="price is-equip px-cut"
          :to="deckLink"
        >
          Use it on {{ deck!.name }}
        </RouterLink>
        <p v-else class="owned">
          {{ item.packCount || item.shards ? 'Claimed' : 'You own it' }}
        </p>
      </template>
      <template v-else>
        <button
          v-for="price in prices"
          :key="price.currency"
          class="price px-cut"
          :class="{
            'is-gold': price.name === 'gold',
            'is-gems': price.name === 'gems',
            'is-short': price.shortfall
          }"
          :disabled="isBusy"
          @click="emit('buy', price)"
        >
          <template v-if="!price.amount">Claim for free</template>
          <template v-else>
            {{ confirming === price.currency ? 'Confirm' : 'Buy for' }}
            <img :src="assets[price.icon].path" :alt="price.name" />
            {{ price.amount.toLocaleString('en') }}
            <small
              v-if="getRealPrice(price.amount, price.currency, gemReference)"
            >
              {{ getRealPrice(price.amount, price.currency, gemReference) }}
            </small>
          </template>
        </button>
      </template>
      <RouterLink
        v-if="item.packCount && unopenedCount"
        class="btn open px-cut"
        :to="{ name: 'ClientV2Packs' }"
      >
        Open your {{ unopenedCount === 1 ? 'pack' : `${unopenedCount} packs` }}
      </RouterLink>
    </div>
  </section>
</template>

<style scoped lang="postcss">
.checkout {
  position: absolute;
  left: 3rem;
  bottom: 3rem;
  display: grid;
  justify-items: start;
  gap: 1rem;
  h2 {
    font-size: 3.4rem;
  }
}
.quantity {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.3rem;
  .btn {
    min-width: 2.5em;
  }
  output {
    min-width: 3.4rem;
    font: 800 2.4rem/1 var(--display);
    text-align: center;
  }
}
.note {
  font-size: 1.2rem;
  color: var(--soft);
}
.prices {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.price {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  height: 4.6rem;
  padding-inline: 1.8rem;
  font-size: 1.45rem;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition: scale 0.45s var(--spring);
  img {
    height: 2.2rem;
  }
  small {
    padding-left: 0.6rem;
    font-size: 1.05rem;
    font-weight: 700;
    border-left: 0.1rem solid #ffffff66;
  }
  &.is-gold {
    color: #2b1a05;
    background: linear-gradient(#ffeeb5, #eebb52 50%, #d6993a 52%, #e4ab49);
  }
  &.is-gems {
    background: linear-gradient(#ff9fd0, #d63f8d 50%, #b42873 52%, #c93882);
  }
  &.is-equip {
    color: var(--ink);
    background: linear-gradient(#a5fbff, #38d3ea 50%, #1fb4d4 52%, #38d3ea);
  }
  &:not(:disabled):hover {
    scale: 1.06;
  }
  &:not(:disabled):active {
    scale: 0.95;
  }
  &.is-short {
    filter: saturate(0.3) brightness(0.75);
  }
}
.owned {
  font-size: 1.4rem;
  color: var(--gold);
}
.prices .open {
  height: 4.6rem;
  font-size: 1.3rem;
}

.is-compact {
  .checkout {
    bottom: 1.5rem;
    gap: 0.6rem;
    h2 {
      font-size: 2.2rem;
    }
  }
  .price,
  .prices .open {
    height: 4rem;
  }
}
</style>
