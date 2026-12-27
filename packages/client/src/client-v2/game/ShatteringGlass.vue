<script setup lang="ts">
import { breakGlass, type Shard, type Spot } from './shards';

/** Cracks around the point where it is hit, then flies into pieces. The slot is what is on the glass. */
const { pane, origin, state } = defineProps<{
  /** its outline, clockwise, in percents of the screen */
  pane: Spot[];
  origin: Spot;
  state: 'whole' | 'cracked' | 'broken';
}>();

const shards = breakGlass(pane, origin, window.innerWidth / window.innerHeight);
const isGone = ref(false);

const percent = (value: number) => `${value.toFixed(3)}%`;
const outline = pane.map(({ x, y }) => `${x}% ${y}%`).join();
const cracks = shards
  .map(({ points }) => `M${points.map(({ x, y }) => `${x} ${y}`).join('L')}Z`)
  .join('');
const styleOf = ({ points, left, top, width, height }: Shard) => ({
  left: percent(left),
  top: percent(top),
  width: percent(width),
  height: percent(height),
  clipPath: `polygon(${points
    .map(
      ({ x, y }) =>
        `${percent(((x - left) / width) * 100)} ${percent(((y - top) / height) * 100)}`
    )
    .join()})`
});
/** the picture stays where it is on the screen: only the piece of it changes */
const pictureOf = ({ left, top, width, height }: Shard) => ({
  left: percent((-left / width) * 100),
  top: percent((-top / height) * 100),
  width: percent(10_000 / width),
  height: percent(10_000 / height)
});

const pieces = useTemplateRef<HTMLElement[]>('pieces');
const random = (min: number, max: number) => min + Math.random() * (max - min);
const fly = (el: HTMLElement, { angle, distance }: Shard) => {
  const power = random(16, 34) * (1.35 - distance * 0.6);
  const x = Math.cos(angle) * power;
  const y = Math.sin(angle) * power - random(2, 9);
  const spin = `${random(-1, 1)}, ${random(-1, 1)}, ${random(-0.4, 0.4)}`;
  const turn = random(60, 210);
  return el.animate(
    [
      { transform: 'none', easing: 'cubic-bezier(0.1, 0.75, 0.4, 1)' },
      {
        transform: `translate3d(${x}vmax, ${y}vmax, 0) rotate3d(${spin}, ${turn * 0.55}deg) scale(${random(0.95, 1.3)})`,
        opacity: 1,
        offset: 0.42,
        easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)'
      },
      {
        transform: `translate3d(${x * 1.35}vmax, ${y + random(45, 75)}vmax, 0) rotate3d(${spin}, ${turn}deg) scale(0.8)`,
        opacity: 0.6
      }
    ],
    // the ones close to the blow leave first
    {
      duration: random(950, 1350),
      delay: distance * 90,
      fill: 'both'
    }
  ).finished;
};

watch(
  () => state,
  async now => {
    if (now !== 'broken' || !pieces.value) return;
    await Promise.allSettled(
      pieces.value.map((el, index) => fly(el, shards[index]))
    );
    isGone.value = true;
  },
  { flush: 'post' }
);
</script>

<template>
  <div v-if="!isGone" class="glass" :class="`is-${state}`">
    <div
      v-if="state !== 'broken'"
      class="whole"
      :style="{ clipPath: `polygon(${outline})` }"
    >
      <slot />
    </div>
    <div
      v-for="(shard, index) in shards"
      :key="index"
      ref="pieces"
      class="shard"
      :style="styleOf(shard)"
    >
      <span class="picture" :style="pictureOf(shard)"><slot /></span>
      <i class="sheen" :style="{ '--sheen': `${(index * 47) % 360}deg` }" />
    </div>
    <svg
      v-if="state === 'cracked'"
      class="cracks"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      :style="{ '--at': `${origin.x}% ${origin.y}%` }"
    >
      <path :d="cracks" vector-effect="non-scaling-stroke" />
    </svg>
  </div>
</template>

<style scoped lang="postcss">
.glass,
.whole,
.cracks {
  position: absolute;
  inset: 0;
}
.glass {
  perspective: 90rem;
  pointer-events: none;
}
.shard {
  position: absolute;
  will-change: transform;
}
.picture {
  position: absolute;
}
/* the light catches each piece at its own angle, once it is one */
.sheen {
  position: absolute;
  inset: 0;
  opacity: 0;
  background: linear-gradient(
    var(--sheen),
    #ffffff80,
    #ffffff14 34% 70%,
    #ffffff4d
  );
  .is-cracked &,
  .is-broken & {
    opacity: 1;
  }
}
.cracks {
  width: 100%;
  height: 100%;
  max-width: none;
  overflow: visible;
  fill: none;
  stroke: white;
  stroke-width: 0.22rem;
  animation: spread 0.09s ease-out;
}
@keyframes spread {
  from {
    clip-path: circle(0 at var(--at));
  }
  to {
    clip-path: circle(120% at var(--at));
  }
}
</style>
