<script setup lang="ts">
import type { CurrencyType } from '@game/api';
import ShopCurrencyIcon from './ShopCurrencyIcon.vue';
import { formatAmount, getCurrencyName } from './useShop';

const {
  amount,
  currency,
  realPrice = null,
  size = 'md'
} = defineProps<{
  amount: number;
  currency: CurrencyType;
  realPrice?: string | null;
  size?: 'sm' | 'md' | 'lg';
}>();

const formatted = computed(() => formatAmount(amount));
</script>

<template>
  <span
    class="shop-price"
    :class="size"
    :aria-label="`${formatted} ${getCurrencyName(currency)}${realPrice ? ` (${realPrice})` : ''}`"
  >
    <ShopCurrencyIcon :currency="currency" class="price-icon" />
    <span class="amount dual-text" :data-text="formatted" aria-hidden="true">
      {{ formatted }}
    </span>
    <span v-if="realPrice" class="real-price" aria-hidden="true">
      {{ realPrice }}
    </span>
  </span>
</template>

<style scoped lang="postcss">
.shop-price {
  --pixel-scale: 1;
  display: inline-flex;
  align-items: center;
  gap: var(--size-1);
  font-family: 'Lato', sans-serif;
  font-weight: var(--font-weight-9);
  line-height: 1;
  white-space: nowrap;
  --top-color: #fff6d0;
  --bottom-color: #e0b552;
  --dual-text-stroke: 4px;

  &.sm {
    font-size: var(--font-size-2);
  }
  &.md {
    font-size: var(--font-size-4);
  }
  &.lg {
    font-size: var(--font-size-6);
    --dual-text-stroke: 5px;
  }
}

.amount {
  line-height: 1.2;
}

.real-price {
  align-self: flex-start;
  margin-inline-start: 2px;
  color: var(--text-2);
  font-size: 0.5em;
  font-weight: var(--font-weight-7);
  -webkit-text-stroke: 3px #000c;
  paint-order: stroke fill;
}
</style>
