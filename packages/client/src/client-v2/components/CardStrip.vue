<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { ANIMATIONS_NAMES } from '@game/engine/src/game/game.enums';
import { sprites } from '@/assets';
import { useSprite } from '@/shared/composables/useSprite';
import { useStage } from '@/client-v2/composables/useStage';

/** The still art of a card, cropped to the size its parent gives it. */
const { card, size = 1.6 } = defineProps<{
  card: CardBlueprint;
  /** screen pixels per sprite pixel, on a 1080p screen */
  size?: number;
}>();

const { scale } = useStage();
const sprite = computed(
  () => sprites[`cards/${card.art.default.sprite}`] ?? null
);
const isMinion = computed(() => card.kind === CARD_KINDS.MINION);
const { activeFrameRect, bgPosition, imageBg } = useSprite({
  sprite,
  kind: () => card.kind,
  animationSequence: () => [
    isMinion.value ? ANIMATIONS_NAMES.BREATHING : ANIMATIONS_NAMES.DEFAULT
  ],
  animated: false
});
</script>

<template>
  <span class="card-strip" :class="{ 'is-minion': isMinion }">
    <i
      v-if="sprite"
      :style="{
        '--scale': size * scale,
        width: `${activeFrameRect.width}px`,
        height: `${activeFrameRect.height}px`,
        backgroundImage: imageBg,
        backgroundPosition: bgPosition,
        backgroundSize: `${sprite.sheetSize.w}px ${sprite.sheetSize.h}px`
      }"
    />
  </span>
</template>

<style scoped lang="postcss">
.card-strip {
  position: relative;
  display: block;
  overflow: hidden;
  > i {
    position: absolute;
    left: 50%;
    top: 50%;
    image-rendering: pixelated;
    background-repeat: no-repeat;
    transform: translate(-50%, -50%) scale(var(--scale));
  }
  /* minions stand at the bottom of their frame */
  &.is-minion > i {
    transform: translate(-50%, -62%) scale(var(--scale));
  }
}
</style>
