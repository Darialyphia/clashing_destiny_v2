<script setup lang="ts">
import { useElementSize, useRafFn } from '@vueuse/core';
import type { Motes } from './looks';
import { useBattleFx } from './useBattleFx';
import { useBattleStage } from './useBattleStage';

/** What drifts in the air over a ground: embers, snow, spores... Nothing that looks like something happened. */
const { motes, pixel } = defineProps<{
  motes: Motes;
  /** units per pixel of the painting */
  pixel: number;
}>();

const { unit } = useBattleStage();
const { isCalm } = useBattleFx();
const canvas = useTemplateRef('canvas');
const { width, height } = useElementSize(canvas);
const size = computed(() => ({
  width: Math.ceil(width.value / (pixel * unit.value || 1)),
  height: Math.ceil(height.value / (pixel * unit.value || 1))
}));

/** In pixels of the painting, by second. */
const SPEEDS: Record<Motes['motion'], { x: number; y: number }> = {
  rise: { x: 3, y: -11 },
  fall: { x: 5, y: 10 },
  drift: { x: 9, y: -1.5 },
  // they stay where they are, and come and go
  twinkle: { x: 0, y: 0 }
};
const makeMote = () => ({
  x: Math.random(),
  y: Math.random(),
  speed: 0.5 + Math.random(),
  /** where it is in its life, and in its swaying */
  phase: Math.random(),
  size: Math.random() < 0.22 ? 2 : 1,
  color: motes.colors[Math.floor(Math.random() * motes.colors.length)]!
});
const all = computed(() => Array.from({ length: motes.count }, makeMote));

let time = 0;
// a few frames per second, like the rest of the pixel art
useRafFn(
  ({ delta }) => {
    const context = canvas.value?.getContext('2d');
    const { width: w, height: h } = size.value;
    if (!context || !w || !h) return;
    time += Math.min(delta, 200) / 1000;
    context.clearRect(0, 0, w, h);
    if (isCalm.value) return;
    const { x: vx, y: vy } = SPEEDS[motes.motion];
    for (const mote of all.value) {
      const life = (time * 0.16 * mote.speed + mote.phase) % 1;
      const sway = Math.sin(time * mote.speed + mote.phase * 40) * 3;
      const x = mote.x * w + vx * mote.speed * time + sway;
      const y = mote.y * h + vy * mote.speed * time;
      context.globalAlpha = Math.sin(life * Math.PI) * 0.8;
      context.fillStyle = mote.color;
      context.fillRect(
        Math.round(((x % w) + w) % w),
        Math.round(((y % h) + h) % h),
        mote.size,
        mote.size
      );
    }
  },
  { fpsLimit: 15 }
);
</script>

<template>
  <canvas
    ref="canvas"
    class="motes"
    :width="size.width"
    :height="size.height"
  />
</template>

<style scoped lang="postcss">
.motes {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  pointer-events: none;
}
</style>
