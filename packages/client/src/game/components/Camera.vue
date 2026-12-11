<script setup lang="ts">
import UiSwitch from '@/ui/components/UiSwitch.vue';
import { useScreenShakeTarget } from '../composables/useScreenShake';

const camera = ref({
  origin: { x: 0, y: 0 },
  scale: 1,
  angle: { x: 45, y: 25, z: -40 },
  offset: { x: 0, y: 0 }
});
onMounted(() => {
  camera.value.angle.x = 0;
  camera.value.angle.y = 0;
  camera.value.angle.z = 0;
});

// hits, deaths and heavy landings shake the board, the hand and the UI stay put
const zoomEl = useTemplateRef<HTMLElement>('zoom');
useScreenShakeTarget(zoomEl);

const isTilted = computed({
  get() {
    return camera.value.angle.x !== 0 || camera.value.angle.y !== 0;
  },
  set(value: boolean) {
    if (value) {
      camera.value.angle.x = 15;
      camera.value.angle.y = 0;
      camera.value.offset.y = -5;
    } else {
      camera.value.angle.x = 0;
      camera.value.angle.y = 0;
      camera.value.offset.y = 0;
    }
  }
});
</script>

<template>
  <div class="options">
    <label>
      <UiSwitch v-model="isTilted" />
      <span class="option-title">Camera tilt</span>
    </label>
  </div>
  <div
    ref="zoom"
    class="camera-zoom"
    :style="{
      transform: ` scale(${camera.scale})`,
      transformOrigin: `${camera.origin.x}px ${camera.origin.y}px`
    }"
  >
    <div
      class="camera-rotate"
      :style="{
        '--board-angle-X': `${camera.angle.x}deg`,
        '--board-angle-Y': `${camera.angle.y}deg`,
        '--board-angle-Z': `${camera.angle.z}deg`
      }"
    >
      <div class="camera-viewport">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.camera-zoom {
  position: absolute;
  pointer-events: none;
  transform-style: preserve-3d;
  pointer-events: none;
  transform: translateZ(0px);
}

.camera-rotate {
  width: 100vw;
  height: 100dvh;
  position: absolute;
  pointer-events: auto;
  transition: transform 1s var(--ease-4);
  transform: rotateY(var(--board-angle-Y)) rotateX(var(--board-angle-X))
    rotateZ(var(--board-angle-Z));
  transform-style: preserve-3d;
  pointer-events: none;
}

.options {
  pointer-events: auto;
  position: fixed;
  bottom: var(--size-11);
  right: var(--size-5);
  z-index: 10;
  label {
    display: flex;
    align-items: center;
    gap: var(--size-2);
    cursor: pointer;
    font-weight: 500;
  }
}

.camera-viewport {
  position: absolute;
  pointer-events: auto;
  top: 0;
  left: 0;
  translate: calc(v-bind('camera.offset.x') * 1%)
    calc(v-bind('camera.offset.y') * 1%);
  transform-style: preserve-3d;
  width: 100vw;
  height: 100dvh;
  transition: translate 1s var(--ease-4);
  /* solves some hover detection issues because of 3D transforms */
  transform: translateZ(0px);
  display: grid;
  align-items: center;
}
</style>
