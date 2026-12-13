<script setup lang="ts">
/** A lit backdrop that shows off a shop item: rotating light rays, a glow in the item's color and twinkling sparkles. */
const {
  accent = 'hsl(265 70% 65%)',
  sparkles = 6,
  intense = false,
  seed = 1
} = defineProps<{
  accent?: string;
  sparkles?: number;
  intense?: boolean;
  // places the sparkles differently from one stage to the next, the same on every render
  seed?: number;
}>();

const random = (index: number, salt: number) => {
  const x = Math.sin((index + 1) * 12.9898 + salt * 78.233 + seed * 37.719) * 43758.5453;
  return x - Math.floor(x);
};

const sparkleStyles = computed(() =>
  Array.from({ length: sparkles }, (_, index) => ({
    left: `${6 + random(index, 1) * 88}%`,
    top: `${6 + random(index, 2) * 84}%`,
    animationDelay: `${(random(index, 3) * 3).toFixed(2)}s`,
    animationDuration: `${(1.4 + random(index, 4) * 1.6).toFixed(2)}s`,
    '--sparkle-scale': random(index, 5) > 0.65 ? 3 : 2
  }))
);
</script>

<template>
  <div class="shop-stage" :class="{ intense }" :style="{ '--accent': accent }">
    <div class="rays" aria-hidden="true" />
    <div class="glow" aria-hidden="true" />
    <span
      v-for="(style, index) in sparkleStyles"
      :key="index"
      class="sparkle"
      :style="style"
      aria-hidden="true"
    />
    <div class="stage-content">
      <slot />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.shop-stage {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  place-items: center;
  background:
    radial-gradient(
      ellipse 70% 60% at 50% 55%,
      color-mix(in srgb, var(--accent) 38%, transparent),
      transparent 72%
    ),
    radial-gradient(ellipse at 50% 120%, #0006, transparent 60%),
    linear-gradient(to bottom, #0c0916, #1b1329 60%, #120d1d);
}

.rays {
  position: absolute;
  inset: -60%;
  z-index: -1;
  background: repeating-conic-gradient(
    from 0deg,
    color-mix(in srgb, var(--accent) 30%, transparent) 0deg 7deg,
    transparent 7deg 20deg
  );
  mask-image: radial-gradient(circle, black 4%, transparent 42%);
  opacity: 0.55;
  animation: spin 48s linear infinite;
  transition:
    opacity 0.4s var(--ease-2),
    scale 0.6s var(--ease-out-3);
}

.glow {
  position: absolute;
  z-index: -1;
  left: 50%;
  top: 55%;
  width: 70%;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--accent) 55%, white 10%),
    transparent 65%
  );
  opacity: 0.35;
  filter: blur(18px);
  animation: breathe 4s var(--ease-in-out-2) infinite alternate;
}

.intense {
  .rays {
    opacity: 0.9;
    animation-duration: 22s;
  }
  .glow {
    opacity: 0.6;
  }
}

.sparkle {
  --_size: calc(9px * var(--sparkle-scale));
  position: absolute;
  z-index: 0;
  width: var(--_size);
  height: var(--_size);
  translate: -50% -50%;
  background-image: url('@/assets/shop/sparkle.png');
  background-size: calc(var(--_size) * 8) var(--_size);
  background-repeat: no-repeat;
  image-rendering: pixelated;
  pointer-events: none;
  animation-name: twinkle;
  animation-timing-function: steps(8);
  animation-iteration-count: infinite;
}

.stage-content {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
}

@keyframes spin {
  to {
    rotate: 1turn;
  }
}

@keyframes breathe {
  to {
    scale: 1.15;
  }
}

@keyframes twinkle {
  to {
    background-position-x: calc(var(--_size) * -8);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rays,
  .glow,
  .sparkle {
    animation: none;
  }
}
</style>
