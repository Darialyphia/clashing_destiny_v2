<script setup lang="ts">
import { useRafFn, useWindowSize } from '@vueuse/core';
import { useStage } from '@/client-v2/composables/useStage';

// drawn in the scene, behind the UI, on the same chunky grid as the background
const COUNT = 46;
const COLORS = ['#f8c7d2', '#ec82b0', '#c9457f', '#ffe9dc'];

const { scale, isMotionReduced } = useStage();
const canvas = useTemplateRef('canvas');
const { width, height } = useWindowSize();

const random = (min: number, max: number) => min + Math.random() * (max - min);
const petals = Array.from({ length: COUNT }, () => ({
  x: Math.random(),
  y: Math.random(),
  depth: random(0.4, 1.3),
  phase: random(0, Math.PI * 2),
  color: COLORS[Math.floor(Math.random() * COLORS.length)]
}));

let wind = 0;
const gust = (power: number) => {
  wind = Math.max(wind, power);
};
defineExpose({ gust });

useRafFn(({ delta, timestamp }) => {
  const context = canvas.value?.getContext('2d');
  if (!context || isMotionReduced.value) return;
  const seconds = Math.min(delta, 50) / 1000;
  wind *= Math.exp(-1.6 * seconds);
  const unit = Math.max(1, Math.round(3 * scale.value));
  context.clearRect(0, 0, width.value, height.value);

  for (const petal of petals) {
    const sway = Math.sin(timestamp / 700 + petal.phase);
    petal.x += (0.035 + sway * 0.02 + wind * 0.55) * petal.depth * seconds;
    petal.y += (0.055 - wind * 0.12) * petal.depth * seconds;
    if (petal.y > 1.03 || petal.x > 1.03) {
      petal.x = random(-0.25, 0.85);
      petal.y = random(-0.3, -0.03);
    }
    const x = Math.round((petal.x * width.value) / unit) * unit;
    const y = Math.round((petal.y * height.value) / unit) * unit;
    const size = petal.depth > 0.9 ? 2 : 1;
    context.fillStyle = petal.color;
    // turning over: long and thin, then square
    if (Math.sin(timestamp / 260 + petal.phase * 3) > 0) {
      context.fillRect(x, y, unit * (size + 2), unit * size);
      context.fillRect(x + unit, y - unit, unit * size, unit);
    } else {
      context.fillRect(x, y, unit * size, unit * (size + 1));
    }
  }
});
</script>

<template>
  <canvas ref="canvas" class="petals" :width="width" :height="height" />
</template>

<style scoped lang="postcss">
.petals {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
</style>
