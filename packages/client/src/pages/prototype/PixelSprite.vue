<script lang="ts">
// where the character stands in its frame: sprites are padded, each differently
type Anchor = { x: number; bottom: number };
const anchors = new Map<string, Anchor>();
</script>

<script setup lang="ts">
import { useRafFn } from '@vueuse/core';
import { assets, sprites } from '@/assets';

/** A minion's sprite, placed by its feet: the element is a point on the ground. */
const {
  id,
  size = 4,
  isFlipped = false,
  loop = 'breathing'
} = defineProps<{
  id: string;
  /** screen pixels per sprite pixel, on a 1080p screen */
  size?: number;
  isFlipped?: boolean;
  loop?: string;
}>();

const canvas = useTemplateRef('canvas');
const sheet = computed(() => sprites[`cards/minions/${id}`]);
const anchor = ref<Anchor | null>(null);
const image = shallowRef<HTMLImageElement | null>(null);

let oneShot: { name: string; onEnd: () => void; onHit?: () => void } | null =
  null;
let frame = 0;
let elapsed = 0;
let drawn = -1;

const currentAnimation = () => {
  const { animations } = sheet.value;
  return (
    animations[oneShot?.name ?? loop] ??
    animations.breathing ??
    Object.values(animations)[0]
  );
};

const draw = (index: number) => {
  const context = canvas.value?.getContext('2d');
  if (!context || !image.value || drawn === index) return;
  const { w, h } = sheet.value.frameSize;
  context.clearRect(0, 0, w, h);
  context.drawImage(image.value, index * w, 0, w, h, 0, 0, w, h);
  drawn = index;
};

const findAnchor = (): Anchor => {
  const { w, h } = sheet.value.frameSize;
  const { data } = canvas.value!.getContext('2d')!.getImageData(0, 0, w, h);
  let left = w;
  let right = 0;
  let bottom = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 128) continue;
    const x = ((i - 3) / 4) % w;
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.floor((i - 3) / 4 / w);
  }
  return { x: (left + right + 1) / 2, bottom: bottom + 1 };
};

watch(
  () => id,
  () => {
    image.value = null;
    const next = new Image();
    next.onload = async () => {
      await nextTick();
      if (!canvas.value) return;
      image.value = next;
      drawn = -1;
      frame = 0;
      draw(sheet.value.animations.breathing?.startFrame ?? 0);
      if (!anchors.has(id)) anchors.set(id, findAnchor());
      anchor.value = anchors.get(id)!;
    };
    next.src = assets[`cards/minions/${id}`].path;
  },
  { immediate: true }
);
watch(
  () => loop,
  () => {
    frame = 0;
  }
);

useRafFn(({ delta }) => {
  if (!image.value) return;
  const animation = currentAnimation();
  const length = animation.endFrame - animation.startFrame + 1;
  elapsed += Math.min(delta, 100);
  while (elapsed >= animation.frameDuration) {
    elapsed -= animation.frameDuration;
    frame++;
    if (oneShot && frame === Math.floor(length * 0.45)) oneShot.onHit?.();
    if (frame >= length) {
      frame = 0;
      const ended = oneShot;
      oneShot = null;
      ended?.onEnd();
      if (ended) return;
    }
  }
  draw(animation.startFrame + (frame % length));
});

/** Plays an animation once, then goes back to the looping one. `onHit` runs when a blow lands. */
const play = (name: string, onHit?: () => void) =>
  new Promise<void>(resolve => {
    oneShot?.onEnd();
    oneShot = { name, onEnd: resolve, onHit };
    frame = 0;
    elapsed = 0;
  });

defineExpose({ play });
</script>

<template>
  <span class="pixel-sprite" :class="{ 'is-ready': anchor }">
    <span class="shadow" :style="{ '--size': size }" />
    <canvas
      ref="canvas"
      :width="sheet.frameSize.w"
      :height="sheet.frameSize.h"
      :style="{
        '--width': sheet.frameSize.w * size,
        '--height': sheet.frameSize.h * size,
        '--anchor-x': (anchor?.x ?? 0) * size,
        '--anchor-bottom': (anchor?.bottom ?? 0) * size,
        '--flip': isFlipped ? -1 : 1
      }"
    />
  </span>
</template>

<style scoped lang="postcss">
.pixel-sprite {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
  opacity: 0;
  &.is-ready {
    opacity: 1;
  }
}

canvas {
  position: absolute;
  max-width: none;
  width: calc(var(--width) / 16 * 1rem);
  height: calc(var(--height) / 16 * 1rem);
  left: calc(var(--anchor-x) / -16 * 1rem);
  top: calc(var(--anchor-bottom) / -16 * 1rem);
  transform-origin: calc(var(--anchor-x) / 16 * 1rem) 0;
  transform: scaleX(var(--flip));
  image-rendering: pixelated;
}

.shadow {
  position: absolute;
  width: calc(var(--size) * 36 / 16 * 1rem);
  height: calc(var(--size) * 9 / 16 * 1rem);
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgb(from var(--ink) r g b / 0.6),
    rgb(from var(--ink) r g b / 0)
  );
}
</style>
