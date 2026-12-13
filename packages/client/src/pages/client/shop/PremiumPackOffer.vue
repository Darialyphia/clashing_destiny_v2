<script setup lang="ts">
import type { PremiumPack } from '@game/api';
import { assets } from '@/assets';
import PremiumGemIcon from '@/player/components/PremiumGemIcon.vue';
import ShopCard from './ShopCard.vue';
import ShopRibbon from './ShopRibbon.vue';
import { formatPrice, getPackImage, GEMS_ACCENT } from './useShop';

const {
  pack,
  bonus = 0,
  isBestValue = false,
  isLoading = false,
  index = 0
} = defineProps<{
  pack: PremiumPack;
  // how many more gems for the money than the reference pack, in percent
  bonus?: number;
  isBestValue?: boolean;
  isLoading?: boolean;
  index?: number;
}>();

const emit = defineEmits<{ select: [] }>();

const image = computed(() => getPackImage(pack, assets));
</script>

<template>
  <ShopCard
    :accent="GEMS_ACCENT"
    :featured="isBestValue"
    :busy="isLoading"
    :seed="index + pack.premiumAmount"
    :index="index"
    :aria-label="`${pack.name} for ${formatPrice(pack)}`"
    @select="emit('select')"
  >
    <template #ribbons>
      <ShopRibbon v-if="isBestValue" color="gold">Best value</ShopRibbon>
      <ShopRibbon v-if="bonus" color="pink">+{{ bonus }}% gems</ShopRibbon>
    </template>

    <template #art>
      <img v-if="image" :src="image" alt="" class="pack-art" />
      <PremiumGemIcon v-else class="fallback-art" />
    </template>

    <h3 class="pack-name dual-text" :data-text="pack.name">{{ pack.name }}</h3>
    <p v-if="pack.description" class="pack-description">
      {{ pack.description }}
    </p>

    <template #footer>
      <span class="price-plate">
        <span class="price-text dual-text" :data-text="formatPrice(pack)">
          {{ formatPrice(pack) }}
        </span>
      </span>
    </template>
  </ShopCard>
</template>

<style scoped lang="postcss">
.pack-art {
  width: calc(107px * 2);
  height: calc(108px * 2);
  image-rendering: pixelated;
  filter: drop-shadow(0 10px 14px #000c);
}

.fallback-art {
  --pixel-scale: 5;
  image-rendering: pixelated;
}

.pack-name {
  margin: 0;
  font-family: 'Lato', sans-serif;
  font-size: var(--font-size-4);
  font-weight: var(--font-weight-9);
  line-height: 1.2;
  --dual-text-stroke: 4px;
  --top-color: #ffe3f1;
  --bottom-color: #ff8cc4;
}

.pack-description {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--text-2);
  font-size: var(--font-size-0);
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.price-plate {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 10rem;
  padding: 0.45em 1.2em;
  border-image: url('@/assets/ui/button.png') 38 fill / 38px;
  font-family: 'Cinzel Decorative', serif;
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-9);
  transition: filter 0.2s var(--ease-2);
}

.shop-card:hover .price-plate {
  filter: brightness(1.35);
}

.price-text {
  --top-color: #efef9f;
  --bottom-color: #d7ad42;
  --dual-text-stroke: 3px;
}
</style>
