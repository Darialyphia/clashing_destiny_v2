<script setup lang="ts">
import { CURRENCY_TYPES, type CurrencyType } from '@game/api';
import GodlIcon from '@/player/components/GodlIcon.vue';
import CraftingShardIcon from '@/player/components/CraftingShardIcon.vue';
import PremiumGemIcon from '@/player/components/PremiumGemIcon.vue';
import { match } from 'ts-pattern';

const { currency } = defineProps<{ currency: CurrencyType }>();

const icon = computed(() =>
  match(currency)
    .with(CURRENCY_TYPES.GOLD, () => GodlIcon)
    .with(CURRENCY_TYPES.CRAFTING_SHARDS, () => CraftingShardIcon)
    .with(CURRENCY_TYPES.PREMIUM, () => PremiumGemIcon)
    .exhaustive()
);
</script>

<template>
  <component :is="icon" class="shop-currency-icon" aria-hidden="true" />
</template>

<style scoped lang="postcss">
.shop-currency-icon {
  flex-shrink: 0;
  image-rendering: pixelated;
}
</style>
