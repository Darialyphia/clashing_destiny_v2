<script setup lang="ts">
import type { VFXBeam } from '@game/engine/src/game/systems/vfx.system';
import { sprites } from '@/assets';
import FxSprite from './FxSprite.vue';
import type { StagePoint } from './useBattleStage';
import { sheetOf } from './useVfx';

/** A sprite that links two places. It's repeated along the way, for its pixels to stay about square. */
const { beam, from, to, pixel } = defineProps<{
  beam: VFXBeam;
  from: StagePoint;
  to: StagePoint;
  /** screen pixels per pixel of the sprite */
  pixel: number;
}>();
const emit = defineEmits<{ end: [] }>();

const sheet = computed(() => sheetOf(beam));
const way = computed(() => {
  const x = to.x - from.x;
  const y = to.y - from.y;
  return { length: Math.hypot(x, y), angle: Math.atan2(y, x) };
});
const parts = computed(() => {
  const width = (sprites[sheet.value]?.frameSize.w ?? 1) * pixel;
  const count = Math.max(1, Math.round(way.value.length / width));
  return { count, stretch: way.value.length / count / width };
});
</script>

<template>
  <div
    class="beam"
    :style="{
      left: `${from.x}px`,
      top: `${from.y}px`,
      width: `${way.length}px`,
      rotate: `${way.angle}rad`
    }"
  >
    <FxSprite
      v-for="part in parts.count"
      :key="part"
      :style="{
        left: `${((part - 0.5) / parts.count) * 100}%`,
        scale: `${parts.stretch} 1`
      }"
      :sheet="sheet"
      :animation="beam.animation"
      :pixel="pixel"
      :look="beam"
      @end="part === 1 && emit('end')"
    />
  </div>
</template>

<style scoped lang="postcss">
.beam {
  position: absolute;
  height: 0;
  transform-origin: 0 0;
  pointer-events: none;
}
</style>
