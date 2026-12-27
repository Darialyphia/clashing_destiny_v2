<script setup lang="ts">
import { useMouse, useRafFn, useWindowSize } from '@vueuse/core';
import { useStage } from '../composables/useStage';

/**
 * The tree everything takes place around, seen with a camera: `--zoom` and `--origin` are set around it.
 * The slot stands on the terrace.
 */
const { isMotionReduced } = useStage();

// parallax
const { x, y } = useMouse({ type: 'client' });
const { width, height } = useWindowSize();
const world = useTemplateRef('world');
const pan = { x: 0, y: 0 };
useRafFn(({ delta }) => {
  if (!world.value || isMotionReduced.value) return;
  const smoothing = 1 - Math.exp(-0.004 * delta);
  const hasMouse = x.value !== 0 || y.value !== 0;
  const targetX = hasMouse ? x.value / width.value - 0.5 : 0;
  const targetY = hasMouse ? y.value / height.value - 0.5 : 0;
  pan.x += (targetX - pan.x) * smoothing;
  pan.y += (targetY - pan.y) * smoothing;
  world.value.style.setProperty('--pan-x', pan.x.toFixed(4));
  world.value.style.setProperty('--pan-y', pan.y.toFixed(4));
});
</script>

<template>
  <div ref="world" class="world">
    <div class="layer" style="--depth: 0.35; --pan: 6">
      <i class="back" />
    </div>
    <div class="layer" style="--depth: 0.45; --pan: 10">
      <i class="clouds" />
    </div>
    <div class="layer" style="--depth: 0.6; --pan: 14">
      <i class="tree" />
    </div>
    <div class="layer" style="--depth: 1; --pan: 22">
      <i class="ground" />
      <!-- moves with the ground: its pillars would slide on it otherwise -->
      <i class="arch" />
      <div class="terrace"><slot /></div>
    </div>
    <div class="layer" style="--depth: 1.5; --pan: 44">
      <i class="front" />
    </div>
    <i class="rays" />
  </div>
</template>

<style scoped lang="postcss">
/* covers the window at the background's ratio, so that the champion stays on its spot */
.world {
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100vw, 100dvh * 16 / 9);
  aspect-ratio: 16 / 9;
  translate: -50% -50%;
}

.layer {
  position: absolute;
  inset: 0;
  transform-origin: var(--origin);
  /* what is close grows more than what is far */
  transform: scale(calc(1 + (var(--zoom) - 1) * var(--depth)));
  transition:
    transform var(--travel),
    transform-origin var(--travel);
  pointer-events: none;
  > * {
    /* of the size of the layer: it never shows its edges */
    translate: calc(var(--pan-x, 0) * var(--pan) * -0.05%)
      calc(var(--pan-y, 0) * var(--pan) * -0.03%);
  }
  > i {
    position: absolute;
    inset: -1.5%;
    background-size: cover;
    background-position: center;
  }
}

.terrace {
  position: absolute;
  inset: 0;
}
.back {
  background-image: url('@/assets/backgrounds/scene/back.webp');
}
/* two times the same clouds, side by side */
.layer > .clouds {
  right: auto;
  width: 206%;
  background-image: url('@/assets/backgrounds/scene/clouds.webp');
  background-size: 50% 100%;
  background-position: 0 0;
  animation: clouds 200s linear infinite;
}
@keyframes clouds {
  from {
    transform: translateX(-50%);
  }
}
.tree {
  background-image: url('@/assets/backgrounds/scene/tree.webp');
}
.ground {
  background-image: url('@/assets/backgrounds/scene/ground.webp');
}
.arch {
  background-image: url('@/assets/backgrounds/scene/arch.webp');
}
.front {
  background-image: url('@/assets/backgrounds/scene/front.webp');
}

.rays {
  position: absolute;
  inset: -20% -10%;
  background: repeating-linear-gradient(
    118deg,
    #fff3d600 0 9%,
    #fff3d640 13% 15%,
    #fff3d600 20% 27%
  );
  mix-blend-mode: soft-light;
  mask: linear-gradient(#000, #0000 78%);
  animation: rays 9s ease-in-out infinite alternate;
}
@keyframes rays {
  from {
    opacity: 0.35;
    transform: translateX(-3%);
  }
  to {
    opacity: 1;
    transform: translateX(3%);
  }
}
</style>
