<script setup lang="ts">
import { useRafFn } from '@vueuse/core';
import { useBattleStage, type StagePoint } from './useBattleStage';

/**
 * From a card to what it's aimed at, in the colour of what it would do there.
 * Drawn outside of Vue on every frame: only the path and the place of its tip change.
 */
const { from, to, color } = defineProps<{
  /** where it starts and ends now, if it's known */
  from: () => StagePoint | null;
  to: () => StagePoint | null;
  color: 'move' | 'attack' | 'score' | 'pick';
}>();
const { width, height } = useBattleStage();
const lines = useTemplateRef('lines');
const tip = useTemplateRef('tip');

const draw = () => {
  const start = from();
  const end = to();
  if (!start || !end || !lines.value || !tip.value) return;
  const distance = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  // a parabola that goes up; straight up there is no room for one, and it leans to the side instead
  const flatness = Math.min(1, (Math.abs(end.x - start.x) / distance) * 1.5);
  const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const rise = Math.min(distance * 0.4, height.value * 0.14);
  const top = Math.min(start.y, end.y) - rise;
  const outward = start.x < width.value / 2 ? -1 : 1;
  const bend = {
    x: middle.x + outward * distance * 0.32 * (1 - flatness),
    y: middle.y + (top - middle.y) * flatness
  };
  const path = `M ${start.x} ${start.y} Q ${bend.x} ${bend.y} ${end.x} ${end.y}`;
  for (const line of lines.value.children) line.setAttribute('d', path);
  tip.value.setAttribute('transform', `translate(${end.x} ${end.y})`);
};
useRafFn(draw);
onMounted(draw);
</script>

<template>
  <svg class="aim" :class="color" aria-hidden="true">
    <g ref="lines">
      <path class="glow is-wide" />
      <path class="glow" />
      <path class="body" />
      <path class="core" />
      <path class="flow" pathLength="100" />
    </g>
    <g ref="tip">
      <circle class="halo" />
      <circle class="end" />
      <circle v-for="n in 4" :key="n" class="spark" :style="{ '--n': n }" />
    </g>
  </svg>
</template>

<style scoped lang="postcss">
.aim {
  --color: #3f86ff;
  --k: calc(var(--u) * 1.25);
  position: absolute;
  z-index: 6;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: visible;
  color: var(--color);
  .is-phone & {
    --k: calc(var(--u) * 0.72);
  }
  &.attack {
    --color: #ff3d3d;
  }
  &.score {
    --color: #ffcf33;
  }
  &.pick {
    --color: #35d6ff;
  }
}
path {
  fill: none;
  stroke: var(--color);
  stroke-linecap: round;
  transition: stroke 0.12s;
}
/* wide and faint lines rather than a blur, that is slow over a whole screen */
.glow {
  stroke-width: calc(var(--k) * 13);
  opacity: 0.3;
  &.is-wide {
    stroke-width: calc(var(--k) * 24);
    opacity: 0.16;
  }
}
.body {
  stroke-width: calc(var(--k) * 6);
}
.core {
  stroke: #fff;
  stroke-width: calc(var(--k) * 2.4);
  opacity: 0.85;
}
/* beads of light that go toward the target */
.flow {
  stroke: #fff;
  stroke-width: calc(var(--k) * 7);
  stroke-dasharray: 0.01 25;
  animation: flow 0.9s linear infinite;
}
@keyframes flow {
  from {
    stroke-dashoffset: 25.01;
  }
}

.end {
  r: calc(var(--k) * 9);
  fill: #fff;
  stroke: var(--color);
  stroke-width: calc(var(--k) * 4);
  transition: stroke 0.12s;
}
.halo {
  r: calc(var(--k) * 24);
  fill: var(--color);
  opacity: 0.35;
  animation: halo 0.9s ease-in-out infinite alternate;
}
@keyframes halo {
  from {
    transform: scale(0.75);
  }
}
.spark {
  r: calc(var(--k) * 3);
  cx: calc(var(--k) * 19);
  fill: var(--color);
  stroke: #fff;
  stroke-width: calc(var(--k) * 1);
  animation: spin 1.3s linear infinite;
  animation-delay: calc(var(--n) * -0.325s);
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .flow,
  .halo,
  .spark {
    animation: none;
  }
}
</style>
