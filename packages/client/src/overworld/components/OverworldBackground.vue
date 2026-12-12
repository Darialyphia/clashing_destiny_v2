<script setup lang="ts">
import { useElementSize, useRafFn } from '@vueuse/core';
import { findNpcInRange, walk } from '../overworldMovement';
import { createOverworldRenderer, getWorldScale } from '../overworldRenderer';
import { useOverworld } from '../useOverworld';
import { isKeyboardTaken } from '../useOverworldKeyboard';

// a longer frame, e.g. after switching tabs, must not send the player through a wall
const MAX_FRAME_MS = 50;

const {
  isPaused,
  isReady,
  player,
  heldDirections,
  hasWalked,
  npcInRangeId,
  talkingNpcId,
  scale,
  origin
} = useOverworld();

const root = useTemplateRef('root');
const canvas = useTemplateRef('canvas');

const { width, height } = useElementSize(root);
watchEffect(() => {
  scale.value = getWorldScale(width.value, height.value);
});
const canvasSize = computed(() => ({
  width: Math.ceil(width.value / scale.value),
  height: Math.ceil(height.value / scale.value)
}));

const movePlayer = (delta: number) => {
  const canWalk = !talkingNpcId.value && !isKeyboardTaken();
  const next = canWalk ? walk(player, heldDirections, delta / 1000) : player;

  player.isWalking = next.x !== player.x || next.y !== player.y;
  if (canWalk && heldDirections.size > 0) {
    player.facing = [...heldDirections].at(-1)!;
  }
  player.x = next.x;
  player.y = next.y;

  if (player.isWalking) hasWalked.value = true;
  npcInRangeId.value = findNpcInRange(player)?.id ?? null;
};

let renderer: Awaited<ReturnType<typeof createOverworldRenderer>> | null = null;
// doesn't advance during a pause, so that the animations resume where they stopped
let time = 0;

const render = (delta: number) => {
  if (!renderer) return;
  const next = renderer.render({
    time,
    delta,
    player,
    npcInRange: isPaused.value
      ? null
      : (talkingNpcId.value ?? npcInRangeId.value)
  });
  if (next.x !== origin.value.x || next.y !== origin.value.y) {
    origin.value = next;
  }
};

const loop = useRafFn(
  ({ delta }) => {
    const frameDelta = Math.min(delta, MAX_FRAME_MS);
    time += frameDelta;
    movePlayer(frameDelta);
    render(frameDelta);
  },
  { immediate: false }
);

watch([isPaused, isReady], () => {
  if (!isReady.value) return;
  if (!isPaused.value) return loop.resume();

  loop.pause();
  // the last frame must not catch the player in the middle of a step
  player.isWalking = false;
  render(0);
});

// resizing a canvas erases it, and nothing else draws it again during a pause
watch(canvasSize, () => render(0), { flush: 'post' });

onMounted(async () => {
  const created = await createOverworldRenderer(canvas.value!);
  // the player may have left while the images were loading
  if (!canvas.value) return;
  renderer = created;
  isReady.value = true;
});
onUnmounted(() => {
  isReady.value = false;
});
</script>

<template>
  <div ref="root" class="overworld-background" aria-hidden="true">
    <canvas
      ref="canvas"
      :class="{ 'is-ready': isReady }"
      :width="canvasSize.width"
      :height="canvasSize.height"
      :style="{ width: `${canvasSize.width * scale}px` }"
    />
  </div>
</template>

<style scoped lang="postcss">
.overworld-background {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  background: #474a8d;
}

canvas {
  position: absolute;
  top: 0;
  left: 0;
  max-width: none;
  image-rendering: pixelated;
  opacity: 0;
  transition: opacity 0.4s var(--ease-2);
  &.is-ready {
    opacity: 1;
  }
}
</style>
