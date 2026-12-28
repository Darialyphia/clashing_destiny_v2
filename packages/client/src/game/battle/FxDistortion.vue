<script setup lang="ts">
import type { VFXDistortion } from '@game/engine/src/game/systems/vfx.system';
import { useRafFn } from '@vueuse/core';
import { CAN_DISTORT, getDistortionMap } from './distortion';

/**
 * Bends what is under it, around the middle of what it's in.
 * Its outline is drawn over it, and is all there is in the browsers that can't bend anything.
 */
const {
  shape,
  radius,
  duration,
  color = '#ffffff'
} = defineProps<{
  shape: VFXDistortion['shape'];
  /** in screen pixels */
  radius: number;
  duration: number;
  color?: string;
}>();
const emit = defineEmits<{ end: [] }>();

const id = useId();
const map = CAN_DISTORT ? getDistortionMap(shape) : null;

const progress = ref(0);
let start = 0;
const { pause } = useRafFn(({ timestamp }) => {
  start ||= timestamp;
  progress.value = Math.min(1, (timestamp - start) / duration);
  if (progress.value < 1) return;
  pause();
  emit('end');
});

/** fades in and out over a part of the time */
const fade = (part: number) =>
  Math.min(1, progress.value / part, (1 - progress.value) / part);
const state = computed(() => {
  switch (shape) {
    case 'vortex':
      return { size: 1, strength: fade(0.2) };
    case 'shockwave': {
      const left = (1 - progress.value) ** 2;
      return { size: 0.1 + 0.9 * (1 - left), strength: Math.sqrt(left) };
    }
    case 'bubble': {
      const wobble = 0.03 * Math.sin((progress.value * duration) / 90);
      return { size: 0.8 + 0.2 * fade(0.15) + wobble, strength: fade(0.15) };
    }
  }
  throw new Error(`Unknown distortion: ${shape satisfies never}`);
});
const size = computed(() => Math.round(radius * 2 * state.value.size));
</script>

<template>
  <div
    class="distortion"
    :class="shape"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      backdropFilter: map ? `url(#${id})` : undefined,
      '--color': color,
      '--strength': state.strength,
      '--turn': `${progress * duration * 0.4}deg`
    }"
  >
    <svg v-if="map" width="0" height="0">
      <filter
        :id="id"
        filterUnits="userSpaceOnUse"
        color-interpolation-filters="sRGB"
        x="0"
        y="0"
        :width="size"
        :height="size"
      >
        <feImage
          :href="map.url"
          x="0"
          y="0"
          :width="size"
          :height="size"
          preserveAspectRatio="none"
          result="map"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="map"
          xChannelSelector="R"
          yChannelSelector="G"
          :scale="map.reach * size * state.strength"
        />
      </filter>
    </svg>
    <i class="drawing" />
  </div>
</template>

<style scoped lang="postcss">
.distortion {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  border-radius: 50%;
  pointer-events: none;
  svg {
    position: absolute;
  }
}
.drawing {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  mix-blend-mode: plus-lighter;
  opacity: var(--strength);
  .vortex & {
    rotate: var(--turn);
    background: repeating-conic-gradient(
      rgb(from var(--color) r g b / 0),
      rgb(from var(--color) r g b / 0.4) 45deg,
      rgb(from var(--color) r g b / 0) 120deg
    );
    mask-image: radial-gradient(closest-side, #000 10%, #0000);
  }
  .shockwave & {
    background: radial-gradient(
      closest-side,
      rgb(from var(--color) r g b / 0) 62%,
      rgb(from var(--color) r g b / 0.3) 90%,
      rgb(from var(--color) r g b / 0.8) 97%,
      rgb(from var(--color) r g b / 0)
    );
  }
  .bubble & {
    background:
      radial-gradient(
        circle at 32% 26%,
        rgb(255 255 255 / 0.6),
        rgb(255 255 255 / 0) 16%
      ),
      radial-gradient(
        closest-side,
        rgb(from var(--color) r g b / 0) 65%,
        rgb(from var(--color) r g b / 0.4) 92%,
        rgb(from var(--color) r g b / 0.9) 97%,
        rgb(from var(--color) r g b / 0)
      );
  }
}
</style>
