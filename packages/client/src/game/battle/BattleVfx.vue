<script setup lang="ts">
import type { Point } from '@game/shared';
import FxBeam from './FxBeam.vue';
import FxDistortion from './FxDistortion.vue';
import FxSprite from './FxSprite.vue';
import type { StagePoint } from './useBattleStage';
import { sheetOf, useVfx, useVfxPixel } from './useVfx';

/** The effects of the cards. They are in the board, under the numbers of its units. */
const { scale } = defineProps<{
  /** the one of the units */
  scale: number;
}>();

const { shown, remove } = useVfx();
const pixel = useVfxPixel(() => scale);
const placeOf = ({
  position,
  offset
}: {
  position: StagePoint;
  offset?: Point;
}) => ({
  left: `${position.x + (offset?.x ?? 0) * pixel.value}px`,
  top: `${position.y - (offset?.y ?? 0) * pixel.value}px`
});
</script>

<template>
  <template v-for="effect in shown" :key="effect.key">
    <FxSprite
      v-if="effect.type === 'sprite'"
      class="card-effect"
      :class="{ 'is-behind': effect.behind }"
      :style="placeOf(effect)"
      :sheet="sheetOf(effect)"
      :animation="effect.animation"
      :pixel="pixel"
      :look="effect"
      @end="remove(effect.key)"
    />
    <FxBeam
      v-else-if="effect.type === 'beam'"
      class="card-effect"
      :beam="effect"
      :from="effect.from"
      :to="effect.to"
      :pixel="pixel"
      @end="remove(effect.key)"
    />
    <FxDistortion
      v-else
      class="card-effect"
      :style="placeOf(effect)"
      :shape="effect.shape"
      :radius="effect.radius * pixel"
      :duration="effect.duration"
      :color="effect.color"
      @end="remove(effect.key)"
    />
  </template>
</template>

<style scoped lang="postcss">
.card-effect {
  /* over the units, under their numbers: see BoardSpace */
  z-index: 904;
  &.is-behind {
    z-index: -1;
  }
}
</style>
