<script lang="ts">
// where the character stands in its frame: sprites are padded, each differently
type Anchor = { x: number; bottom: number; height: number };
const anchors = new Map<string, Anchor>();
</script>

<script setup lang="ts">
import { useRafFn } from '@vueuse/core';
import { assets, sprites } from '@/assets';

/** A minion's sprite, placed by its feet: the element is a point on the ground. */
const {
  id,
  folder = 'minions',
  size = 4,
  isFlipped = false,
  isPaused = false,
  loop = 'breathing'
} = defineProps<{
  id: string;
  /** the kind of card it is on */
  folder?: string;
  /** screen pixels per sprite pixel, on a 1080p screen */
  size?: number;
  isFlipped?: boolean;
  isPaused?: boolean;
  loop?: string;
}>();

const canvas = useTemplateRef('canvas');
const sheet = computed(() => sprites[`cards/${folder}/${id}`]);
const anchor = ref<Anchor | null>(null);
const image = shallowRef<HTMLImageElement | null>(null);

type PlayOptions = {
  /** stays on its last frame */
  isHeld?: boolean;
  isReversed?: boolean;
  /** at most this long before the blow: some swings take their time */
  hitWithin?: number;
};
/** when a blow lands, from 0 to 1 */
const HIT_AT = 0.45;
type OneShot = PlayOptions & {
  name: string;
  onEnd: () => void;
  onHit?: () => void;
  isOver?: boolean;
};
let oneShot: OneShot | null = null;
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
  let top = h;
  let bottom = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 128) continue;
    const x = ((i - 3) / 4) % w;
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.floor((i - 3) / 4 / w);
    top = Math.min(top, bottom);
  }
  return {
    x: (left + right + 1) / 2,
    bottom: bottom + 1,
    height: bottom + 1 - top
  };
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
    next.src = assets[`cards/${folder}/${id}`].path;
  },
  { immediate: true }
);
watch(
  () => loop,
  () => {
    if (!oneShot?.isOver) frame = 0;
  }
);

useRafFn(({ delta }) => {
  if (!image.value || isPaused || oneShot?.isOver) return;
  const animation = currentAnimation();
  const length = animation.endFrame - animation.startFrame + 1;
  const hitFrame = Math.floor(length * HIT_AT);
  const isSwinging = oneShot?.hitWithin && frame < hitFrame;
  const swing = hitFrame * animation.frameDuration;
  elapsed +=
    Math.min(delta, 100) *
    (isSwinging ? Math.max(1, swing / oneShot!.hitWithin!) : 1);
  while (elapsed >= animation.frameDuration) {
    elapsed -= animation.frameDuration;
    frame++;
    if (oneShot && frame === hitFrame) oneShot.onHit?.();
    if (frame >= length) {
      if (oneShot?.isHeld) {
        frame = length - 1;
        oneShot.isOver = true;
        oneShot.onEnd();
        break;
      }
      frame = 0;
      const ended = oneShot;
      oneShot = null;
      ended?.onEnd();
      if (ended) return;
    }
  }
  const step = frame % length;
  draw(
    oneShot?.isReversed
      ? animation.endFrame - step
      : animation.startFrame + step
  );
});

/** Plays an animation once, then goes back to the looping one. `onHit` runs when a blow lands. */
const play = (name: string, onHit?: () => void, options: PlayOptions = {}) =>
  new Promise<void>(resolve => {
    oneShot?.onEnd();
    oneShot = { ...options, name, onEnd: resolve, onHit };
    frame = 0;
    elapsed = 0;
  });

/** how tall the character is, in sprite pixels: undefined until it is loaded */
const height = computed(() => anchor.value?.height);

defineExpose({ play, height });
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
  width: calc(var(--width) / 16 * var(--rem, 1rem));
  height: calc(var(--height) / 16 * var(--rem, 1rem));
  left: calc(var(--anchor-x) / -16 * var(--rem, 1rem));
  top: calc(var(--anchor-bottom) / -16 * var(--rem, 1rem));
  transform-origin: calc(var(--anchor-x) / 16 * var(--rem, 1rem)) 0;
  transform: scaleX(var(--flip));
  image-rendering: pixelated;
}

.shadow {
  position: absolute;
  width: calc(var(--size) * 36 / 16 * var(--rem, 1rem));
  height: calc(var(--size) * 9 / 16 * var(--rem, 1rem));
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgb(from var(--ink) r g b / 0.6),
    rgb(from var(--ink) r g b / 0)
  );
}
</style>
