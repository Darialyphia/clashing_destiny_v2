<script setup lang="ts">
import { useRafFn } from '@vueuse/core';
import type { StagePoint } from '@/game/battle/useBattleStage';
import { useBattleStage } from '@/game/battle/useBattleStage';
import { useStageBoxes } from '@/game/battle/useDrag';
import {
  useTutorial,
  type TutorialPath
} from '@/pages/client/tutorial/useTutorial';
import { useGuide } from './useGuide';

/** Arrows over the board: where things can go, and where they can't. */
const { currentStepTextBox, tutorial } = useTutorial();
const { unit, isPhone } = useBattleStage();
const { boxOf } = useStageBoxes();
const { isAside } = useGuide();

const paths = computed(() =>
  isAside.value ? [] : (currentStepTextBox.value?.paths ?? [])
);

/** In units: how far something comes from, or goes to, when it isn't on the board. */
const OUTSIDE = 330;
/** In units: what an arrow joins stays in sight. */
const GAP = 42;
const find = (end: TutorialPath['from']) => {
  if (typeof end === 'string') return null;
  const element = end(tutorial.value.ctx);
  return element?.isConnected ? boxOf(element).center : null;
};
const endsOf = ({ from, to }: TutorialPath) => {
  const start = find(from);
  const end = find(to);
  const known = start ?? end;
  if (!known) return null;
  const beside = (side: TutorialPath['from']): StagePoint => ({
    x:
      known.x +
      OUTSIDE *
        (isPhone.value ? 0.45 : 1) *
        unit.value *
        (side === 'left' ? -1 : 1),
    y: known.y
  });
  if (!start && typeof from !== 'string') return null;
  if (!end && typeof to !== 'string') return null;
  return { start: start ?? beside(from), end: end ?? beside(to) };
};

type Ends = NonNullable<ReturnType<typeof endsOf>>;
/** What they join can move: followed on every frame. */
const places = shallowRef<Array<Ends | null>>([]);
useRafFn(() => {
  if (!paths.value.length && !places.value.length) return;
  const now = paths.value.map(endsOf);
  if (JSON.stringify(now) !== JSON.stringify(places.value)) places.value = now;
});

const thickness = computed(() => (isPhone.value ? 4 : 9) * unit.value);
const arrows = computed(() =>
  paths.value.flatMap(({ label, isForbidden }, index) => {
    const place = places.value[index];
    if (!place) return [];
    const { start: first, end: last } = place;
    const length = Math.hypot(last.x - first.x, last.y - first.y);
    const gap = GAP * (isPhone.value ? 0.45 : 1) * unit.value;
    const inwards = {
      x: ((last.x - first.x) / length) * gap,
      y: ((last.y - first.y) / length) * gap
    };
    const start = { x: first.x + inwards.x, y: first.y + inwards.y };
    const end = { x: last.x - inwards.x, y: last.y - inwards.y };
    // a slight curve, upwards
    const bend = {
      x: (start.x + end.x) / 2,
      y: (start.y + end.y) / 2 - length * 0.16
    };
    const middle = {
      x: (start.x + 2 * bend.x + end.x) / 4,
      y: (start.y + 2 * bend.y + end.y) / 4
    };
    const angle = Math.atan2(end.y - bend.y, end.x - bend.x);
    const size = thickness.value * 3.2;
    const corner = (turn: number) =>
      `${end.x + Math.cos(angle + turn) * size},${end.y + Math.sin(angle + turn) * size}`;
    // the line stops where the head starts
    const neck = {
      x: end.x - Math.cos(angle) * size * 0.4,
      y: end.y - Math.sin(angle) * size * 0.4
    };
    return [
      {
        index,
        label,
        isForbidden,
        middle,
        line: `M${start.x},${start.y} Q${bend.x},${bend.y} ${neck.x},${neck.y}`,
        head: [
          `${end.x + Math.cos(angle) * size * 0.3},${end.y + Math.sin(angle) * size * 0.3}`,
          corner(Math.PI * 0.82),
          corner(-Math.PI * 0.82)
        ].join(' ')
      }
    ];
  })
);
</script>

<template>
  <div
    v-if="arrows.length"
    class="paths"
    :style="{ '--thickness': `${thickness}px` }"
    aria-hidden="true"
  >
    <svg>
      <g
        v-for="{ index, isForbidden, line, head } in arrows"
        :key="index"
        :class="{ 'is-forbidden': isForbidden }"
        :style="{ '--at': index }"
      >
        <path class="edge" :d="line" pathLength="1" />
        <polygon class="edge" :points="head" />
        <path class="line" :d="line" pathLength="1" />
        <polygon class="head" :points="head" />
      </g>
    </svg>
    <span
      v-for="{ index, isForbidden, label, middle } in arrows.filter(
        ({ label, isForbidden }) => label || isForbidden
      )"
      :key="index"
      :class="isForbidden ? 'cross' : 'outlined label'"
      :style="{
        left: `${middle.x}px`,
        top: `${middle.y}px`,
        '--at': index
      }"
    >
      {{ isForbidden ? '' : label }}
    </span>
  </div>
</template>

<style scoped lang="postcss">
.paths {
  position: absolute;
  z-index: 24;
  inset: 0;
  pointer-events: none;
}
svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
g {
  --color: #ffd76e;
  &.is-forbidden {
    --color: #ff6b5e;
  }
}
path {
  fill: none;
  stroke: var(--color);
  stroke-width: var(--thickness);
  stroke-dasharray: 1;
  animation: drawn 0.5s calc(0.25s + var(--at) * 0.6s) ease-out both;
}
polygon {
  fill: var(--color);
  animation: shown 0.15s calc(0.7s + var(--at) * 0.6s) both;
}
path.edge {
  stroke: #0d0a11;
  stroke-width: calc(var(--thickness) * 1.8);
}
polygon.edge {
  stroke: #0d0a11;
  stroke-width: calc(var(--thickness) * 0.8);
}
span {
  position: absolute;
  translate: -50% -50%;
  animation: shown 0.2s calc(0.75s + var(--at) * 0.6s) both;
}
.label {
  --stroke: 7;
  font:
    900 calc(var(--u) * 28) / 1 'Lato',
    sans-serif;
  color: #fff8e4;
  white-space: nowrap;
  .is-phone & {
    --stroke: 4;
    font-size: calc(var(--u) * 14);
  }
}
/* over the middle of the arrow that it crosses out */
.cross {
  --size: 64;
  width: calc(var(--u) * var(--size));
  aspect-ratio: 1;
  .is-phone & {
    --size: 32;
  }
  &::before,
  &::after {
    content: '';
    position: absolute;
    inset: 40% 0;
    rotate: 45deg;
    background: #ff6b5e;
    box-shadow: 0 0 0 calc(var(--thickness) * 0.4) #0d0a11;
  }
  &::after {
    rotate: -45deg;
    /* no edge over the other bar */
    box-shadow: none;
  }
}
@keyframes drawn {
  from {
    stroke-dashoffset: 1;
  }
}
@keyframes shown {
  from {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  path,
  polygon,
  span {
    animation: none;
  }
}
</style>
