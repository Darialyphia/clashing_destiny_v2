<script setup lang="ts">
import { useMouse, useRafFn, useWindowSize } from '@vueuse/core';
import { useScene } from '../composables/useScene';
import { useStage } from '../composables/useStage';
import { GROUND, SCENES } from '../scenes';
import SceneLayers from './SceneLayers.vue';

/**
 * The place everything happens in, seen with a camera: `--zoom` and `--origin` are set around it.
 * The slot stands on its ground.
 */
const { isMotionReduced } = useStage();

// a new scene is only shown once its images are there
const { sceneId } = useScene();
const shownId = ref(sceneId.value);
const shown = computed(() => SCENES[shownId.value]);
watch(sceneId, async id => {
  const { behindChampion, inFrontOfChampion } = SCENES[id];
  await Promise.allSettled(
    [...behindChampion, ...inFrontOfChampion].map(layer => {
      const image = new Image();
      image.src = layer.image;
      return image.decode();
    })
  );
  if (sceneId.value === id) shownId.value = id;
});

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
  <div ref="world" class="world" :style="{ background: shown.color }">
    <SceneLayers :scene-id="shownId" :layers="shown.behindChampion" />
    <div
      class="scene-layer"
      :style="{ '--depth': GROUND.depth, '--pan': GROUND.pan }"
    >
      <div class="ground"><slot /></div>
    </div>
    <SceneLayers :scene-id="shownId" :layers="shown.inFrontOfChampion" />
    <i v-if="shown.light === 'rays'" class="rays" />
    <div
      v-else
      class="scene-layer corona"
      :style="{
        '--depth': shown.behindChampion[0].depth,
        '--pan': shown.behindChampion[0].pan
      }"
    >
      <i />
    </div>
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

.world :deep(.scene-layer) {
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
}
.ground {
  position: absolute;
  inset: 0;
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

/* a ring around the black sun: it stays black, and the light moves with it */
.corona {
  mix-blend-mode: screen;
  > i {
    position: absolute;
    inset: -1.5%;
    background: radial-gradient(
      20% 35.5% at 50% 14.2%,
      #0000 26%,
      #ff9a3d8c 28%,
      #ff5fc033 55%,
      #0000
    );
    animation: corona 5s ease-in-out infinite alternate;
  }
}
@keyframes corona {
  from {
    opacity: 0.25;
  }
}
</style>
