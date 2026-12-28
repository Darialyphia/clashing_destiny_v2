<script setup lang="ts">
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import type { VFXSprite } from '@game/engine/src/game/systems/vfx.system';
import { sprites, type SpriteData } from '@/assets';
import { useSprite } from '@/shared/composables/useSprite';

/** An effect that plays once, around the middle of what it's in. */
const {
  sheet,
  animation,
  pixel,
  look = {}
} = defineProps<{
  sheet: string;
  animation: string;
  /** screen pixels per pixel of the sprite */
  pixel: number;
  look?: Pick<
    VFXSprite,
    'tint' | 'flipX' | 'flipY' | 'rotation' | 'reverse' | 'additive'
  >;
}>();
const emit = defineEmits<{ end: [] }>();

const reversed = (data: SpriteData): SpriteData => {
  const last = data.frames.length - 1;
  return {
    ...data,
    frames: data.frames.toReversed(),
    animations: Object.fromEntries(
      Object.entries(data.animations).map(
        ([name, { startFrame, endFrame, frameDuration }]) => [
          name,
          {
            startFrame: last - endFrame,
            endFrame: last - startFrame,
            frameDuration
          }
        ]
      )
    )
  };
};
const sprite = computed(() => {
  const data = sprites[sheet]!;
  return look.reverse ? reversed(data) : data;
});
const { activeFrameRect, bgPosition, imageBg, isDone } = useSprite({
  sprite,
  animationSequence: () => [animation],
  kind: CARD_KINDS.SPELL,
  repeat: false,
  scalePositionByPixelScale: true
});
watch(isDone, () => {
  if (isDone.value) emit('end');
});

const sheetSize = computed(() => {
  const { w, h } = sprite.value.sheetSize;
  return `${pixel * w}px ${pixel * h}px`;
});
/** the color is only where the sprite is */
const tint = computed(
  () =>
    look.tint && {
      backgroundColor: look.tint,
      backgroundBlendMode: 'multiply',
      maskImage: imageBg.value,
      maskPosition: bgPosition.value,
      maskSize: sheetSize.value,
      maskRepeat: 'no-repeat'
    }
);
const transform = computed(() => {
  const { rotation = 0, flipX, flipY } = look;
  if (!rotation && !flipX && !flipY) return undefined;
  return `rotate(${rotation}deg) scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`;
});
</script>

<template>
  <i
    v-if="!isDone"
    class="fx"
    :class="{ 'is-additive': look.additive }"
    :style="{
      '--pixel-scale': pixel,
      width: `${pixel * activeFrameRect.width}px`,
      height: `${pixel * activeFrameRect.height}px`,
      backgroundImage: imageBg,
      backgroundPosition: bgPosition,
      backgroundSize: sheetSize,
      transform,
      ...(tint || {})
    }"
  />
</template>

<style scoped lang="postcss">
.fx {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  background-repeat: no-repeat;
  pointer-events: none;
}
.is-additive {
  mix-blend-mode: plus-lighter;
}
</style>
