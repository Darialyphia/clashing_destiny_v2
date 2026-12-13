<script setup lang="ts">
import { useMe } from '@/auth/composables/useMe';
import { useTweenedNumber } from '@/shared/composables/useTweenedNumber';
import {
  SHOP_GEMS_CATEGORY,
  usePremiumCurrencyEnabled
} from '../composables/usePremiumCurrency';
import GodlIcon from './GodlIcon.vue';
import PremiumGemIcon from './PremiumGemIcon.vue';

const { data: me } = useMe();
const isPremiumCurrencyEnabled = usePremiumCurrencyEnabled();

const { value: gold, direction: goldDirection } = useTweenedNumber(
  () => me.value?.wallet.gold
);
const { value: gems, direction: gemsDirection } = useTweenedNumber(
  () => me.value?.wallet.premium
);

// in the shop it only switches to the gem tab, without adding a history entry
const route = useRoute();
const isInShop = computed(() => route.name === 'Shop');
const gemsLink = computed(() => ({
  name: 'Shop' as const,
  query: {
    ...(isInShop.value ? route.query : {}),
    category: SHOP_GEMS_CATEGORY
  }
}));
</script>

<template>
  <div v-if="me" class="currencies" role="group" aria-label="Your balance">
    <div class="currency" :class="goldDirection">
      <GodlIcon class="currency-icon" />
      <span
        class="currency-amount dual-text"
        :data-text="gold.toLocaleString()"
        :aria-label="`${me.wallet.gold.toLocaleString()} gold`"
      >
        {{ gold.toLocaleString() }}
      </span>
    </div>
    <div class="currency gems" :class="gemsDirection">
      <PremiumGemIcon class="currency-icon" />
      <span
        class="currency-amount dual-text"
        :data-text="gems.toLocaleString()"
        :aria-label="`${me.wallet.premium.toLocaleString()} gems`"
      >
        {{ gems.toLocaleString() }}
      </span>
      <RouterLink
        v-if="isPremiumCurrencyEnabled"
        :to="gemsLink"
        :replace="isInShop"
        class="add-gems"
        aria-label="Get gems"
        title="Get gems"
      >
        <span class="i-mdi-plus" aria-hidden="true" />
      </RouterLink>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.currencies {
  --pixel-scale: 1;
  display: flex;
  align-items: center;
  gap: var(--size-2);
}

.currency {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  min-width: 8rem;
  padding: var(--size-1) var(--size-3) var(--size-1) var(--size-2);
  border: 2px solid hsl(var(--color-primary-hsl) / 0.35);
  border-radius: var(--radius-pill);
  background: linear-gradient(to bottom, #0009, #000c);

  transition:
    border-color 0.3s var(--ease-2),
    box-shadow 0.3s var(--ease-2);

  &.gems {
    padding-inline-end: var(--size-1);
    border-color: hsl(330 80% 60% / 0.45);
  }

  &.down {
    border-color: hsl(0 80% 60% / 0.8);
    box-shadow: 0 0 16px hsl(0 80% 60% / 0.5);
  }
  &.up {
    border-color: hsl(140 70% 55% / 0.8);
    box-shadow: 0 0 16px hsl(140 70% 55% / 0.5);
  }
}

.currency-icon {
  image-rendering: pixelated;
}

.currency-amount {
  flex: 1;
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-9);
  font-variant-numeric: tabular-nums;
  --dual-text-stroke: 4px;

  .gems & {
    --top-color: #ffe3f1;
    --bottom-color: #ff8cc4;
  }
}

.add-gems {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 2px solid #ffd1e6;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ff9fd2, #d93a8a 60%, #8f1d58);
  color: white;
  font-size: var(--font-size-2);
  text-decoration: none;
  box-shadow: 0 0 12px hsl(330 85% 62% / 0.6);
  animation: beckon 2.4s var(--ease-in-out-2) infinite;
  transition: scale 0.2s var(--ease-spring-3);
  &:hover,
  &:focus-visible {
    scale: 1.15;
    animation: none;
  }
}

@keyframes beckon {
  0%,
  70%,
  100% {
    box-shadow: 0 0 12px hsl(330 85% 62% / 0.6);
  }
  85% {
    box-shadow: 0 0 22px hsl(330 85% 70% / 0.95);
  }
}

@media (prefers-reduced-motion: reduce) {
  .add-gems {
    animation: none;
  }
}
</style>
