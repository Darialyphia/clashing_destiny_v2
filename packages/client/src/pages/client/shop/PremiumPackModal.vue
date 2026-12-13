<script setup lang="ts">
import { CURRENCY_TYPES, type PremiumPack } from '@game/api';
import { assets } from '@/assets';
import { useMe } from '@/auth/composables/useMe';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import FancyButton from '@/ui/components/FancyButton.vue';
import PremiumGemIcon from '@/player/components/PremiumGemIcon.vue';
import ShopCheckout from './ShopCheckout.vue';
import ShopCurrencyIcon from './ShopCurrencyIcon.vue';
import ShopPrice from './ShopPrice.vue';
import ShopRibbon from './ShopRibbon.vue';
import {
  formatAmount,
  formatPrice,
  getPackBonus,
  getPackImage,
  GEMS_ACCENT,
  useBuyPremiumPack,
  useShopContext
} from './useShop';

const isOpened = defineModel<boolean>('isOpened', { required: true });
const { pack } = defineProps<{ pack: PremiumPack }>();

const { gemReferencePack, bestValuePack } = useShopContext();
const { data: me } = useMe();

// the player can switch to the best value pack without leaving the modal
const selected = ref<PremiumPack>(pack);
watch(isOpened, opened => {
  if (opened) selected.value = pack;
});
watch(
  () => pack,
  next => {
    selected.value = next;
  }
);

const image = computed(() => getPackImage(selected.value, assets));
const bonus = computed(() =>
  getPackBonus(selected.value, gemReferencePack.value)
);
const isBestValue = computed(
  () => bestValuePack.value?.priceId === selected.value.priceId
);
const upgrade = computed(() =>
  bestValuePack.value && !isBestValue.value ? bestValuePack.value : null
);
const balance = computed(() => me.value?.wallet.premium ?? 0);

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
const buy = () => {
  isRedirecting.value = true;
  // on success the page navigates to the checkout, so the loading state is left on
  createCheckout({ priceId: selected.value.priceId });
};
</script>

<template>
  <ShopCheckout
    v-model:is-opened="isOpened"
    :title="selected.name"
    :accent="GEMS_ACCENT"
  >
    <template #ribbons>
      <ShopRibbon v-if="isBestValue" color="gold">Best value</ShopRibbon>
      <ShopRibbon v-if="bonus" color="pink">+{{ bonus }}% gems</ShopRibbon>
    </template>

    <template #showcase>
      <img
        v-if="image"
        :key="selected.priceId"
        :src="image"
        alt=""
        class="showcase-gems"
      />
      <PremiumGemIcon v-else class="showcase-fallback" />
    </template>

    <header>
      <span class="eyebrow">Gems</span>
      <h2 class="title dual-text" :data-text="selected.name">
        {{ selected.name }}
      </h2>
      <p v-if="selected.description" class="description">
        {{ selected.description }}
      </p>
    </header>

    <section aria-label="Includes">
      <h3 class="section-title">Includes</h3>
      <ul class="contents">
        <li class="content-line">
          <ShopCurrencyIcon :currency="CURRENCY_TYPES.PREMIUM" class="content-icon" />
          <span class="content-quantity">
            {{ formatAmount(selected.premiumAmount) }}
          </span>
          <span>Gems</span>
        </li>
      </ul>
    </section>

    <dl class="receipt">
      <div class="receipt-row">
        <dt>Your balance</dt>
        <dd>
          <ShopPrice size="sm" :amount="balance" :currency="CURRENCY_TYPES.PREMIUM" />
        </dd>
      </div>
      <div class="receipt-row total">
        <dt>Total</dt>
        <dd
          :key="selected.priceId"
          class="money-total dual-text"
          :data-text="formatPrice(selected)"
        >
          {{ formatPrice(selected) }}
        </dd>
      </div>
      <div class="receipt-row">
        <dt>After purchase</dt>
        <dd>
          <ShopPrice
            size="sm"
            :amount="balance + selected.premiumAmount"
            :currency="CURRENCY_TYPES.PREMIUM"
          />
        </dd>
      </div>
    </dl>

    <template #footer>
      <button
        v-if="upgrade"
        type="button"
        class="gem-pack-suggestion"
        :disabled="isRedirecting"
        @click="selected = upgrade"
      >
        <img
          :src="getPackImage(upgrade, assets) ?? undefined"
          alt=""
          class="suggestion-art"
        />
        <span class="suggestion-text">
          <span class="suggestion-name">Best value: {{ upgrade.name }}</span>
          <span class="suggestion-bonus">
            +{{ getPackBonus(upgrade, selected) }}% gems for your money
          </span>
        </span>
        <span class="suggestion-price">Switch · {{ formatPrice(upgrade) }}</span>
      </button>
      <div class="cta">
        <FancyButton
          size="lg"
          class="buy-button"
          :text="isRedirecting ? 'Redirecting...' : `Buy for ${formatPrice(selected)}`"
          :is-loading="isRedirecting"
          @click="buy"
        />
      </div>
      <p class="note">
        <span class="i-mdi-lock" aria-hidden="true" />
        You will pay on a secure checkout page, then come back here.
      </p>
    </template>
  </ShopCheckout>
</template>

<style scoped lang="postcss">
.showcase-gems {
  --art-scale: 3;
  width: calc(107px * var(--art-scale));
  height: calc(108px * var(--art-scale));
  image-rendering: pixelated;
  filter: drop-shadow(0 14px 20px #000c);
  animation: swap-in 0.45s var(--ease-spring-3);
  @screen lt-md {
    --art-scale: 2;
  }
}

.showcase-fallback {
  --pixel-scale: 8;
  image-rendering: pixelated;
}

.money-total {
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-9);
  line-height: 1.2;
  --pixel-scale: 1;
  --dual-text-stroke: 5px;
  --top-color: #fff6d0;
  --bottom-color: #e0b552;
  animation: swap-in 0.3s var(--ease-spring-3);
}

.buy-button {
  @screen lt-md {
    width: 100%;
    font-size: var(--font-size-4);
  }
}

.note {
  @screen lt-md {
    text-align: center;
  }
  /* inline so it stays with the first word when the note wraps */
  & > [class^='i-'] {
    display: inline-block;
    margin-inline-end: var(--size-1);
    vertical-align: -2px;
  }
}

@keyframes swap-in {
  from {
    scale: 0.85;
    opacity: 0;
  }
}
</style>
