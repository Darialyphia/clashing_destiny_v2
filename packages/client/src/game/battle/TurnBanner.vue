<script setup lang="ts">
import { useTurns } from './useTurns';

/** Tells that a new turn starts, over the line between the two halves. */
const { banner } = useTurns();
</script>

<template>
  <Transition name="banner">
    <div v-if="banner" :key="banner.title" class="banner" role="status">
      <i class="band" />
      <strong class="outlined">{{ banner.title }}</strong>
      <span class="outlined">{{ banner.detail }}</span>
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
.banner {
  --size: 1;
  position: absolute;
  z-index: 35;
  inset-inline: 0;
  top: var(--seam-at);
  translate: 0 -50%;
  display: grid;
  justify-items: center;
  gap: calc(var(--u) * var(--size) * 8);
  padding-block: calc(var(--u) * var(--size) * 34);
  pointer-events: none;
  .is-phone & {
    --size: 0.5;
  }
}
.band {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, #0d0a1100, #0d0a11f2 22% 78%, #0d0a1100);
  &::before,
  &::after {
    content: '';
    position: absolute;
    inset-inline: 12%;
    height: calc(var(--step) * 0.8);
    background: linear-gradient(90deg, #0000, var(--gold) 30% 70%, #0000);
  }
  &::before {
    top: 0;
  }
  &::after {
    bottom: 0;
  }
}
strong,
span {
  position: relative;
}
strong {
  font: 800 calc(var(--u) * var(--size) * 92) / 1 var(--display);
  color: #ffe9ad;
}
span {
  font: 600 calc(var(--u) * var(--size) * 32) / 1.2 var(--display);
  color: #f0e6d8;
}
.banner-enter-active,
.banner-leave-active {
  transition: opacity 0.2s ease;
  .band {
    transition: transform 0.3s var(--ease-out-3);
  }
  strong {
    transition: transform 0.3s var(--ease-out-3);
  }
}
.banner-enter-from,
.banner-leave-to {
  opacity: 0;
  .band {
    transform: scaleY(0);
  }
}
.banner-enter-from strong {
  transform: scale(1.7);
}
@media (prefers-reduced-motion: reduce) {
  .band,
  strong {
    transform: none !important;
  }
}
</style>
