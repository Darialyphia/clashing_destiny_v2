<script setup lang="ts">
import type { PremiumPack } from '@game/api';
import PremiumGemIcon from '@/player/components/PremiumGemIcon.vue';
import { formatPrice } from './useShop';

const { pack, isLoading, disabled } = defineProps<{
  pack: PremiumPack;
  isLoading: boolean;
  disabled: boolean;
}>();

const emit = defineEmits<{ buy: [] }>();
</script>

<template>
  <button
    class="offer-card surface-transparent"
    :disabled="disabled"
    :aria-busy="isLoading"
    @click="emit('buy')"
  >
    <img v-if="pack.image" :src="pack.image" :alt="pack.name" class="icon" />
    <PremiumGemIcon v-else class="icon fallback-icon" />

    <div class="name">{{ pack.name }}</div>

    <p v-if="pack.description" class="description">{{ pack.description }}</p>

    <div class="price">
      {{ isLoading ? 'Redirecting...' : formatPrice(pack) }}
    </div>
  </button>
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
  &:hover:not(:disabled) {
    box-shadow: 0 0 10px #fff8;
  }
  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }
}

.icon {
  width: calc(107px * var(--pixel-scale));
  height: calc(108px * var(--pixel-scale));
  object-fit: contain;
  filter: drop-shadow(0 8px 12px hsl(0 0% 0% / 0.55));
  margin-inline: auto;
}

.fallback-icon {
  --pixel-scale: 3;
  width: calc(32px * var(--pixel-scale));
  height: calc(32px * var(--pixel-scale));
  image-rendering: pixelated;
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
  margin-block: auto;
}

.price {
  margin-block-start: auto;
  padding: var(--size-2);
  border: 1px solid hsl(var(--color-primary-hsl) / 0.5);
  background: hsl(var(--color-primary-hsl) / 0.15);
  color: var(--primary);
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
}
</style>
