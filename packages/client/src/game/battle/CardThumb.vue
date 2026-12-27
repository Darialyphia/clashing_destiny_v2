<script setup lang="ts">
import { assets, sprites } from '@/assets';
import type { CardFace } from './battle';
import { useBattleStage } from './useBattleStage';

/** What is on a card, still and close up, in a small square. */
const { face, size } = defineProps<{
  /** nothing when the card is hidden */
  face: CardFace | null;
  /** in units */
  size: number;
}>();
const { unit } = useBattleStage();

/** How close: a minion is only a part of its sprite. */
const ZOOM = { minion: 1.5, other: 1 };
const style = computed(() => {
  const box = size * unit.value;
  const base = { width: `${box}px`, height: `${box}px` };
  const sprite = face && sprites[face.art.sprite];
  const image = face && assets[face.art.sprite]?.css;
  if (!sprite || !image) return base;
  const { frameSize, sheetSize, animations } = sprite;
  const frame = (animations.breathing ?? animations.default)?.startFrame ?? 0;
  const zoom = face.kind === 'MINION' ? ZOOM.minion : ZOOM.other;
  const scale = (box * zoom) / Math.min(frameSize.w, frameSize.h);
  const x = -frame * frameSize.w * scale - (frameSize.w * scale - box) / 2;
  // the head rather than the feet
  const y = -(frameSize.h * scale - box) * 0.6;
  return {
    ...base,
    backgroundImage: image,
    backgroundSize: `${sheetSize.w * scale}px ${sheetSize.h * scale}px`,
    backgroundPosition: `${x}px ${y}px`
  };
});
</script>

<template>
  <i class="thumb" :class="{ 'is-hidden': !face }" :style="style" />
</template>

<style scoped lang="postcss">
.thumb {
  display: block;
  flex: none;
  background-color: #1a1622;
  background-repeat: no-repeat;
  image-rendering: pixelated;
  &.is-hidden {
    background: url('@/assets/ui/card/v3/card-back-small.png') center / cover;
  }
}
</style>
