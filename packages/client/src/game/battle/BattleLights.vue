<script setup lang="ts">
import { useBattleStage } from './useBattleStage';
import { useVfx, useVfxPixel, type ShownLight } from './useVfx';

/** The flashes of the effects of the cards, over the board and the ground around it. */
const { scale } = defineProps<{
  /** the one of the units */
  scale: number;
}>();

const { width, height } = useBattleStage();
const { lights, remove } = useVfx();
const pixel = useVfxPixel(() => scale);

const styleOf = ({ places, radius, color, duration }: ShownLight) => {
  const middle = (axis: 'x' | 'y') =>
    places.reduce((sum, place) => sum + place[axis], 0) / places.length;
  const reach = radius
    ? radius * pixel.value
    : Math.hypot(width.value, height.value) * 0.75;
  return {
    '--color': color,
    '--x': `${middle('x')}px`,
    '--y': `${middle('y')}px`,
    '--reach': `${reach}px`,
    animationDuration: `${duration}ms`
  };
};
</script>

<template>
  <i
    v-for="light in lights"
    :key="light.key"
    class="light"
    :class="{ 'is-local': light.radius }"
    :style="styleOf(light)"
    @animationend="remove(light.key)"
  />
</template>

<style scoped lang="postcss">
.light {
  --strength: 0.55;
  position: absolute;
  /* larger than the stage, like the ground: it shakes with it */
  --out: calc(var(--u) * -14);
  inset: var(--out);
  background: radial-gradient(
    circle at calc(var(--x) - var(--out)) calc(var(--y) - var(--out)),
    rgb(from var(--color) r g b / var(--strength)),
    rgb(from var(--color) r g b / calc(var(--strength) * 0.45)) 35%,
    rgb(from var(--color) r g b / 0) var(--reach)
  );
  mix-blend-mode: color-dodge;
  pointer-events: none;
  opacity: 0;
  animation: flash linear;
  &.is-local {
    inset: auto;
    left: var(--x);
    top: var(--y);
    width: calc(var(--reach) * 2);
    height: calc(var(--reach) * 2);
    translate: -50% -50%;
    background: radial-gradient(
      closest-side,
      rgb(from var(--color) r g b / var(--strength)),
      rgb(from var(--color) r g b / 0)
    );
  }
}
@keyframes flash {
  35% {
    opacity: 1;
    animation-timing-function: ease-out;
  }
}
</style>
