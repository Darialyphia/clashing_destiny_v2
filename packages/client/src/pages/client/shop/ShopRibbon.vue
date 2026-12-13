<script setup lang="ts">
const { color = 'red' } = defineProps<{
  color?: 'red' | 'gold' | 'green' | 'pink';
}>();
</script>

<template>
  <span class="shop-ribbon" :class="color">
    <slot />
  </span>
</template>

<style scoped lang="postcss">
.shop-ribbon {
  display: inline-flex;
  align-items: center;
  gap: var(--size-1);
  height: 28px;
  padding: 0 16px 3px;
  /* the top and bottom halves meet in the middle, so the stitching keeps the 2x pixel scale when repeated */
  border-image-slice: 7 5 fill;
  border-image-width: 14px 10px;
  border-image-repeat: repeat;
  image-rendering: pixelated;
  color: white;
  font-family: 'Lato', sans-serif;
  font-size: var(--font-size-00);
  font-weight: var(--font-weight-9);
  letter-spacing: 0.08em;
  line-height: 1;
  text-transform: uppercase;
  white-space: nowrap;
  -webkit-text-stroke: 3px #0009;
  paint-order: stroke fill;
  filter: drop-shadow(0 3px 0 #0007);

  &.red {
    border-image-source: url('@/assets/shop/ribbon-red.png');
  }
  &.gold {
    border-image-source: url('@/assets/shop/ribbon-gold.png');
    color: #3a2208;
    -webkit-text-stroke: 3px #fff5;
  }
  &.green {
    border-image-source: url('@/assets/shop/ribbon-green.png');
  }
  &.pink {
    border-image-source: url('@/assets/shop/ribbon-pink.png');
  }
}
</style>
