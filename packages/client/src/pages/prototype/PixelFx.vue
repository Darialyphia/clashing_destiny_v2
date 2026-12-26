<script setup lang="ts">
import { useRafFn, useWindowSize } from '@vueuse/core';
import type { BurstOptions, FlowOptions } from './usePrototype';
import { usePrototype } from './usePrototype';

// square sparks over the UI: bursts for impacts, flows for currency being spent
type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  path?: FlowOptions & { bend: number };
};

const { scale, isMotionReduced } = usePrototype();
const canvas = useTemplateRef('canvas');
const { width, height } = useWindowSize();
let sparks: Spark[] = [];
let isBlank = true;

const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = (colors: string[]) =>
  colors[Math.floor(Math.random() * colors.length)];

const burst = ({
  x,
  y,
  colors,
  count = 26,
  power = 1,
  lift = 0.3
}: BurstOptions) => {
  if (isMotionReduced.value) return;
  for (let i = 0; i < count; i++) {
    const angle = random(0, Math.PI * 2);
    const speed = random(120, 620) * power * scale.value;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * (1 - lift) - speed * lift,
      age: 0,
      life: random(0.35, 0.95),
      size: random(1, 3.4),
      color: pick(colors)
    });
  }
};

const flow = ({ from, to, colors, count = 24 }: FlowOptions) => {
  if (isMotionReduced.value) return;
  for (let i = 0; i < count; i++) {
    sparks.push({
      ...from,
      vx: 0,
      vy: 0,
      age: -i * 0.018,
      life: 0.6,
      size: random(2, 4),
      color: pick(colors),
      path: { from, to, colors, bend: random(-160, 160) * scale.value }
    });
  }
};

useRafFn(({ delta }) => {
  const context = canvas.value?.getContext('2d');
  if (!context || (!sparks.length && isBlank)) return;
  const seconds = Math.min(delta, 50) / 1000;
  const unit = Math.max(1, Math.round(3 * scale.value));
  context.clearRect(0, 0, width.value, height.value);
  // the last ones still have to be wiped off on the next frame
  isBlank = sparks.length === 0;

  for (const spark of sparks) {
    spark.age += seconds;
    if (spark.age < 0) continue;
    const progress = Math.min(1, spark.age / spark.life);
    if (spark.path) {
      const { from, to, bend } = spark.path;
      const eased = progress * progress;
      const arc = Math.sin(progress * Math.PI) * bend;
      spark.x = from.x + (to.x - from.x) * eased + arc * 0.4;
      spark.y = from.y + (to.y - from.y) * eased + arc;
    } else {
      const drag = Math.exp(-2.6 * seconds);
      spark.vx *= drag;
      spark.vy = spark.vy * drag + 900 * scale.value * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
    }
    const size = spark.path
      ? Math.round(spark.size) * unit
      : Math.ceil(spark.size * (1 - progress)) * unit;
    context.fillStyle = spark.color;
    context.fillRect(
      Math.round(spark.x / unit) * unit,
      Math.round(spark.y / unit) * unit,
      size,
      size
    );
  }
  sparks = sparks.filter(spark => spark.age < spark.life);
});

defineExpose({ burst, flow });
</script>

<template>
  <canvas ref="canvas" class="pixel-fx" :width="width" :height="height" />
</template>

<style scoped lang="postcss">
.pixel-fx {
  position: fixed;
  inset: 0;
  z-index: 65;
  pointer-events: none;
}
</style>
