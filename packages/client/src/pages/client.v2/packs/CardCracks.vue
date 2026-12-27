<script setup lang="ts">
/** Light breaks through the back of a card, further with each beat. */
const { beats, of } = defineProps<{ beats: number; of: number }>();

const SIZE = { width: 127, height: 184 };
const BRANCHES = 11;

/** jagged lines from the middle to the edges, that fork on the way */
const makeCracks = () => {
  const center = { x: SIZE.width / 2, y: SIZE.height / 2 };
  const paths: { d: string; width: number; delay: number }[] = [];
  const grow = (
    from: { x: number; y: number },
    heading: number,
    steps: number,
    width: number,
    delay: number
  ) => {
    let { x, y } = from;
    let angle = heading;
    let d = `M${x} ${y}`;
    for (let step = 0; step < steps; step++) {
      angle = heading + (Math.random() - 0.5) * 1.5;
      const length = 9 + Math.random() * 13;
      x += Math.cos(angle) * length;
      y += Math.sin(angle) * length;
      d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
      if (width > 1 && Math.random() < 0.45) {
        const side = Math.random() < 0.5 ? -1 : 1;
        grow({ x, y }, angle + side * 0.8, 3, width * 0.6, delay + step * 0.05);
      }
    }
    paths.push({ d, width, delay });
  };
  for (let i = 0; i < BRANCHES; i++) {
    const heading = (i / BRANCHES) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    grow(center, heading, 8, 1.5 + Math.random(), Math.random() * 0.08);
  }
  return paths;
};
const cracks = makeCracks();
</script>

<template>
  <svg
    class="cracks"
    :viewBox="`0 0 ${SIZE.width} ${SIZE.height}`"
    :style="{ '--left': 1 - beats / of }"
    aria-hidden="true"
  >
    <path
      v-for="({ d, width, delay }, index) in cracks"
      :key="index"
      :d="d"
      :stroke-width="width"
      :style="{ transitionDelay: `${delay}s` }"
      pathLength="1"
    />
  </svg>
</template>

<style scoped lang="postcss">
.cracks {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  /* where an anticipating card rises to: see PackCardV2.vue */
  transform: translateY(-6%) translateZ(232px);
  filter: drop-shadow(0 0 2px #ffd36b) drop-shadow(0 0 7px #ff8a1f)
    drop-shadow(0 0 16px #ff8a1f);
  pointer-events: none;
}
path {
  fill: none;
  stroke: #fffbe8;
  stroke-linejoin: bevel;
  stroke-dasharray: 1;
  stroke-dashoffset: var(--left);
  transition: stroke-dashoffset 0.28s cubic-bezier(0.1, 1, 0.3, 1);
}
</style>
