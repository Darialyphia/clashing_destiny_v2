<script setup lang="ts">
import { useRafFn, useWindowSize } from '@vueuse/core';
import { clamp } from '@game/shared';
import { useScene } from '@/client-v2/composables/useScene';
import { useStage } from '@/client-v2/composables/useStage';

// petals or embers, drawn in the scene, behind the UI, on the same chunky grid as the sprites
const COUNT = 46;

const { scale, isMotionReduced } = useStage();
const { scene } = useScene();
const canvas = useTemplateRef('canvas');
const { width, height } = useWindowSize();

const random = (min: number, max: number) => min + Math.random() * (max - min);
const petals = Array.from({ length: COUNT }, () => ({
  x: Math.random(),
  y: Math.random(),
  depth: random(0.4, 1.3),
  phase: random(0, Math.PI * 2),
  color: Math.random()
}));

let wind = 0;
const gust = (power: number) => {
  wind = Math.max(wind, power);
};
defineExpose({ gust });

// those of the previous scene fade out, then the next ones fade in
let { particles } = scene.value;
let opacity = 1;
const FADE_SECONDS = 0.4;

useRafFn(({ delta, timestamp }) => {
  const context = canvas.value?.getContext('2d');
  if (!context || isMotionReduced.value) return;
  const seconds = Math.min(delta, 50) / 1000;
  wind *= Math.exp(-1.6 * seconds);
  const unit = Math.max(1, Math.round(3 * scale.value));
  context.clearRect(0, 0, width.value, height.value);
  const isLeaving = particles !== scene.value.particles;
  opacity = clamp(
    opacity + ((isLeaving ? -1 : 1) * seconds) / FADE_SECONDS,
    0,
    1
  );
  if (!opacity) particles = scene.value.particles;
  context.globalAlpha = opacity;
  const { colors, motion } = particles;

  for (const petal of petals) {
    const sway = Math.sin(timestamp / 700 + petal.phase);
    petal.x += (0.035 + sway * 0.02 + wind * 0.55) * petal.depth * seconds;
    petal.y += (0.055 - wind * 0.12) * petal.depth * seconds;
    if (petal.y > 1.03 || petal.x > 1.03) {
      petal.x = random(-0.25, 0.85);
      petal.y = random(-0.3, -0.03);
    }
    const x = Math.round((petal.x * width.value) / unit) * unit;
    // embers take the same way as petals, upside down
    const top = motion === 'rise' ? 1 - petal.y : petal.y;
    const y = Math.round((top * height.value) / unit) * unit;
    const size = petal.depth > 0.9 ? 2 : 1;
    context.fillStyle = colors[Math.floor(petal.color * colors.length)];
    if (motion === 'rise') {
      context.fillRect(x, y, unit * size, unit * size);
      continue;
    }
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
