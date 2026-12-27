<script setup lang="ts">
import { useRafFn, useWindowSize } from '@vueuse/core';
import { useStage } from '../composables/useStage';

/** Sparks that rise for a victory, ash that falls on a defeat: on the same grid as the other particles. */
const { kind } = defineProps<{ kind: 'sparks' | 'ash' }>();

const LOOKS = {
  sparks: {
    count: 90,
    colors: ['#ffffff', '#ffe9a8', '#ffc94d', '#f0902e'],
    rise: -0.26,
    sway: 0.018
  },
  ash: {
    count: 70,
    colors: ['#c9c5d1', '#8f8a99', '#5d5866', '#3a3441'],
    rise: 0.075,
    sway: 0.035
  }
};
const { count, colors, rise, sway } = LOOKS[kind];

const { scale, isMotionReduced } = useStage();
const canvas = useTemplateRef('canvas');
const { width, height } = useWindowSize();
const random = (min: number, max: number) => min + Math.random() * (max - min);

const motes = Array.from({ length: count }, (_, index) => ({
  x: Math.random(),
  // they come in from where they start, instead of being there at once
  y: rise < 0 ? random(1, 2) : random(-1, 0),
  depth: random(0.45, 1.4),
  phase: random(0, Math.PI * 2),
  color: colors[index % colors.length]
}));

useRafFn(({ delta, timestamp }) => {
  const context = canvas.value?.getContext('2d');
  if (!context || isMotionReduced.value) return;
  const seconds = Math.min(delta, 50) / 1000;
  const unit = Math.max(1, Math.round(3 * scale.value));
  context.clearRect(0, 0, width.value, height.value);
  for (const mote of motes) {
    mote.y += rise * mote.depth * seconds;
    if (mote.y < -0.03 || mote.y > 1.03) {
      if (rise < 0 ? mote.y < 0 : mote.y > 1) {
        mote.y = rise < 0 ? 1.02 : -0.02;
        mote.x = Math.random();
      }
    }
    if (mote.y < -0.03 || mote.y > 1.03) continue;
    const x = mote.x + Math.sin(timestamp / 900 + mote.phase) * sway;
    const size = mote.depth > 1.1 ? 3 : mote.depth > 0.7 ? 2 : 1;
    // sparks go out on their way up
    context.globalAlpha =
      rise < 0
        ? Math.max(0, Math.min(1, mote.y * 1.5 + 0.05)) *
          (0.55 + 0.45 * Math.sin(timestamp / 130 + mote.phase * 5))
        : 0.75;
    context.fillStyle = mote.color;
    context.fillRect(
      Math.round((x * width.value) / unit) * unit,
      Math.round((mote.y * height.value) / unit) * unit,
      size * unit,
      size * unit
    );
  }
  context.globalAlpha = 1;
});
</script>

<template>
  <canvas ref="canvas" class="motes" :width="width" :height="height" />
</template>

<style scoped lang="postcss">
.motes {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
</style>
