<script setup lang="ts">
import { useRafFn } from '@vueuse/core';
import { FLOW, useBattleFx, type Burst, type Flow } from './useBattleFx';
import { useBattleStage, type StagePoint } from './useBattleStage';

/** Square sparks over the board. The canvas has one pixel per pixel of the art: there is little to draw. */
type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  weight: number;
  path?: { from: StagePoint; to: StagePoint; bend: StagePoint };
};

const { unit, pixelSize, isPhone, width, height } = useBattleStage();
const { particles } = useBattleFx();
const canvas = useTemplateRef('canvas');
/** screen pixels per pixel of the canvas */
const pixel = computed(() => pixelSize(isPhone.value ? 1.5 : 3));
/** units go further on a large screen */
const reach = computed(() => (isPhone.value ? 0.45 : 1) * unit.value);

let sparks: Spark[] = [];
let isBlank = true;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = (colors: string[]) =>
  colors[Math.floor(Math.random() * colors.length)]!;

const burst = (
  at: StagePoint,
  { colors, count = 24, power = 1, lift = 0.3, weight = 1, spread }: Burst
) => {
  for (let i = 0; i < count; i++) {
    const angle = random(0, Math.PI * 2);
    const speed = random(90, 560) * power * reach.value;
    sparks.push({
      x: at.x + random(-1, 1) * (spread?.x ?? 0) * unit.value,
      y: at.y + random(-1, 1) * (spread?.y ?? 0) * unit.value,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * (1 - lift) - speed * lift,
      age: 0,
      life: random(0.3, 0.85) * (weight < 0.5 ? 1.3 : 1),
      size: random(1, 3.4),
      color: pick(colors),
      weight
    });
  }
};

const flow = (
  from: StagePoint,
  to: StagePoint,
  { colors, count = 20 }: Flow
) => {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  // across the way
  const side = { x: -(to.y - from.y) / far, y: (to.x - from.x) / far };
  for (let i = 0; i < count; i++) {
    const bend = random(-0.22, 0.22) * far;
    sparks.push({
      ...from,
      vx: 0,
      vy: 0,
      age: -i * 0.012,
      life: FLOW / 1000,
      size: random(1, 3.2),
      color: pick(colors),
      weight: 0,
      path: { from, to, bend: { x: side.x * bend, y: side.y * bend } }
    });
  }
};

useRafFn(({ delta }) => {
  const context = canvas.value?.getContext('2d');
  if (!context || (!sparks.length && isBlank)) return;
  const seconds = Math.min(delta, 50) / 1000;
  context.clearRect(0, 0, canvas.value!.width, canvas.value!.height);
  // the last ones still have to be wiped off on the next frame
  isBlank = !sparks.length;
  for (const spark of sparks) {
    spark.age += seconds;
    if (spark.age < 0) continue;
    const progress = Math.min(1, spark.age / spark.life);
    if (spark.path) {
      const { from, to, bend } = spark.path;
      const eased = progress * progress;
      const arc = Math.sin(progress * Math.PI);
      spark.x = from.x + (to.x - from.x) * eased + arc * bend.x;
      spark.y = from.y + (to.y - from.y) * eased + arc * bend.y;
    } else {
      const drag = Math.exp(-(spark.weight < 0.5 ? 4.5 : 2.6) * seconds);
      spark.vx *= drag;
      spark.vy = spark.vy * drag + 900 * reach.value * spark.weight * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
    }
    const size = Math.ceil(spark.size * (spark.path ? 1 : 1 - progress));
    context.fillStyle = spark.color;
    context.fillRect(
      Math.round(spark.x / pixel.value),
      Math.round(spark.y / pixel.value),
      size,
      size
    );
  }
  sparks = sparks.filter(({ age, life }) => age < life);
});

onMounted(() => (particles.value = { burst, flow }));
onUnmounted(() => (particles.value = null));
</script>

<template>
  <canvas
    ref="canvas"
    class="particles"
    :width="Math.ceil(width / pixel)"
    :height="Math.ceil(height / pixel)"
  />
</template>

<style scoped lang="postcss">
.particles {
  position: absolute;
  z-index: 24;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  pointer-events: none;
}
</style>
