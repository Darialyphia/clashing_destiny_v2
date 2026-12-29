<script setup lang="ts">
import type { FieldEffect } from './battle';

/** What cards do to the ground of a battlefield, for as long as they last. */
const { effects, pixel } = defineProps<{
  effects: FieldEffect[];
  /** units per pixel of the painting */
  pixel: number;
}>();
</script>

<template>
  <TransitionGroup
    tag="div"
    name="effect"
    type="transition"
    class="field-effects"
    :style="{ '--p': `calc(var(--u) * ${pixel})` }"
    aria-hidden="true"
  >
    <i
      v-for="{ type, side } in effects"
      :key="`${type}-${side}`"
      class="effect"
      :class="[type, side]"
    />
  </TransitionGroup>
</template>

<style scoped lang="postcss">
.field-effects {
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* under the shade and the frame of the battlefield */
  isolation: isolate;
}
/* every size is in pixels of the paintings, that are a little larger than a battlefield */
.effect {
  --w: calc(var(--p) * 228);
  --h: calc(var(--p) * 154);
  position: absolute;
  left: calc(50% - var(--w) / 2);
  top: calc(50% - var(--h) / 2);
  width: var(--w);
  height: var(--h);
  background-size: var(--w) var(--h);
  image-rendering: pixelated;
}
/* from the bottom one to the top one: all of them can be seen at once */
.blinding-snowstorm {
  z-index: 0;
}
.entropic-decay {
  z-index: 1;
}
.tremor {
  z-index: 2;
}
.dynasty-standard {
  z-index: 3;
}
.lasting-judgment {
  z-index: 4;
}
.bellow {
  z-index: 5;
}

/* split open from under the Location, that isn't in the middle of the painting */
.tremor {
  translate: calc(var(--p) * -30) 0;
  background-image:
    url('@/assets/fx/battlefield/tremor-magma.png'),
    url('@/assets/fx/battlefield/tremor.png');
}

.blinding-snowstorm {
  overflow: hidden;
  background-image: url('@/assets/fx/battlefield/snowstorm.png');
  /* flakes blown over the snow: one more tile on each axis, to loop seamlessly */
  &::after {
    content: '';
    position: absolute;
    top: calc(var(--h) * -1);
    left: 0;
    width: calc(var(--w) * 2);
    height: calc(var(--h) * 2);
    background: url('@/assets/fx/battlefield/snowstorm-wind.png') 0 0 / var(--w)
      var(--h);
    animation: wind 5s linear infinite;
  }
}
@keyframes wind {
  to {
    translate: calc(var(--w) * -1) var(--h);
  }
}

/* twelve frames, one after the other */
.entropic-decay,
.dynasty-standard,
.lasting-judgment,
.bellow {
  background-size: calc(var(--w) * 12) var(--h);
  animation: frames var(--duration) steps(12) infinite;
}
@keyframes frames {
  to {
    background-position-x: calc(var(--w) * -12);
  }
}
.entropic-decay {
  --duration: 1.8s;
  background-image: url('@/assets/fx/battlefield/entropic-decay.png');
}

/* these are for one player: they are painted for the one at the bottom */
.theirs {
  scale: 1 -1;
}
.dynasty-standard {
  --duration: 2.4s;
  background-image: url('@/assets/fx/battlefield/dynasty-standard.png');
}
.lasting-judgment {
  --duration: 2.4s;
  background-image: url('@/assets/fx/battlefield/lasting-judgment.png');
}
.bellow {
  --duration: 1.4s;
  background-image: url('@/assets/fx/battlefield/bellow.png');
}

.effect-enter-active,
.effect-leave-active {
  transition: opacity 0.6s;
}
.effect-enter-from,
.effect-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .effect,
  .effect::after {
    animation: none !important;
  }
}
</style>
