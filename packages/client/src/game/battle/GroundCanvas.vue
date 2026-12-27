<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import type { Ground } from './looks';
import { paintGround } from './paint-ground';
import { useBattleStage } from './useBattleStage';

/** A ground painted in pixel art, whatever its size. */
const {
  ground,
  pixel,
  seed = 1
} = defineProps<{
  ground: Ground;
  /** units per pixel of the painting */
  pixel: number;
  seed?: number;
}>();

const { unit } = useBattleStage();
const canvas = useTemplateRef('canvas');
const { width, height } = useElementSize(canvas);
const size = computed(() => ({
  width: Math.ceil(width.value / (pixel * unit.value || 1)),
  height: Math.ceil(height.value / (pixel * unit.value || 1))
}));

watch(
  [size, () => ground, () => seed],
  () => {
    if (!canvas.value || !unit.value) return;
    canvas.value.width = size.value.width;
    canvas.value.height = size.value.height;
    paintGround(canvas.value, ground, seed);
  },
  { flush: 'post' }
);
</script>

<template>
  <canvas ref="canvas" class="ground" />
</template>

<style scoped lang="postcss">
.ground {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}
</style>
