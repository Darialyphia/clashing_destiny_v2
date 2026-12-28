<script setup lang="ts">
import type { SceneLayer } from '../scenes';

/** Some of the images of a scene: they fade into those of the next one when it changes. */
const { sceneId, layers } = defineProps<{
  sceneId: string;
  layers: SceneLayer[];
}>();
</script>

<template>
  <div class="layers">
    <Transition name="fade">
      <div :key="sceneId" class="layers">
        <div
          v-for="layer in layers"
          :key="layer.image"
          class="scene-layer"
          :style="{ '--depth': layer.depth, '--pan': layer.pan }"
        >
          <i
            :class="layer.motion"
            :style="{ backgroundImage: `url(${layer.image})` }"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
.layers {
  position: absolute;
  inset: 0;
  isolation: isolate;
  pointer-events: none;
}
i {
  position: absolute;
  inset: -1.5%;
  background-size: cover;
  background-position: center;
}

/* two times the same image, side by side */
.drift {
  right: auto;
  width: 206%;
  background-size: 50% 100%;
  background-position: 0 0;
  animation: drift 200s linear infinite;
}
@keyframes drift {
  from {
    transform: translateX(-50%);
  }
}
.float {
  animation: float 7s ease-in-out infinite alternate;
}
@keyframes float {
  from {
    transform: translateY(-0.35%);
  }
  to {
    transform: translateY(0.35%);
  }
}

/* the previous scene fades out over the next one, which is complete under it */
.fade-leave-active {
  z-index: 1;
  transition: opacity var(--fade);
}
.fade-leave-to {
  opacity: 0;
}
</style>
