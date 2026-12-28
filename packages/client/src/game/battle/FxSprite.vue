<script setup lang="ts">
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { sprites } from '@/assets';
import { useSprite } from '@/shared/composables/useSprite';

/** An effect that plays once, around the middle of what it's in. */
const { sheet, animation, pixel } = defineProps<{
  sheet: string;
  animation: string;
  /** screen pixels per pixel of the sprite */
  pixel: number;
}>();
const sprite = computed(() => sprites[sheet]!);
const { activeFrameRect, bgPosition, imageBg, isDone } = useSprite({
  sprite,
  animationSequence: () => [animation],
  kind: CARD_KINDS.SPELL,
  repeat: false,
  scalePositionByPixelScale: true
});
</script>

<template>
  <i
    v-if="!isDone"
    class="fx"
    :style="{
      '--pixel-scale': pixel,
      width: `${pixel * activeFrameRect.width}px`,
      height: `${pixel * activeFrameRect.height}px`,
      backgroundImage: imageBg,
      backgroundPosition: bgPosition,
      backgroundSize: `${pixel * sprite.sheetSize.w}px ${pixel * sprite.sheetSize.h}px`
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
</style>
