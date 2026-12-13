<script setup lang="ts">
import { useMe } from '@/auth/composables/useMe';
import GodlIcon from '@/player/components/GodlIcon.vue';
import PremiumGemIcon from '@/player/components/PremiumGemIcon.vue';
import { formatAmount, useShopContext, useTweenedNumber } from './useShop';

const { data: me } = useMe();
const { isPremiumCurrencyEnabled, showGems } = useShopContext();

const { value: gold, direction: goldDirection } = useTweenedNumber(
  () => me.value?.wallet.gold
);
const { value: gems, direction: gemsDirection } = useTweenedNumber(
  () => me.value?.wallet.premium
);
</script>

<template>
  <div v-if="me" class="shop-wallet" aria-label="Your balance">
    <div class="wallet-entry" :class="goldDirection">
      <GodlIcon class="wallet-icon" />
      <span
        class="wallet-amount dual-text"
        :data-text="formatAmount(gold)"
        :aria-label="`${formatAmount(me.wallet.gold)} gold`"
      >
        {{ formatAmount(gold) }}
      </span>
    </div>
    <div class="wallet-entry gems" :class="gemsDirection">
      <PremiumGemIcon class="wallet-icon" />
      <span
        class="wallet-amount dual-text"
        :data-text="formatAmount(gems)"
        :aria-label="`${formatAmount(me.wallet.premium)} gems`"
      >
        {{ formatAmount(gems) }}
      </span>
      <button
        v-if="isPremiumCurrencyEnabled"
        type="button"
        class="add-gems"
        aria-label="Get gems"
        title="Get gems"
        @click="showGems"
      >
        <span class="i-mdi-plus" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.shop-wallet {
  --pixel-scale: 1;
  display: flex;
  align-items: center;
  gap: var(--size-2);
}

.wallet-entry {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  min-width: 8rem;
  padding: var(--size-1) var(--size-3) var(--size-1) var(--size-2);
  border: 2px solid hsl(var(--color-primary-hsl) / 0.35);
  border-radius: var(--radius-pill);
  background: linear-gradient(to bottom, #0009, #000c);
  box-shadow: inset 0 1px 0 #fff1, 0 4px 10px #0008;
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

.wallet-icon {
  image-rendering: pixelated;
}

.wallet-amount {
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
