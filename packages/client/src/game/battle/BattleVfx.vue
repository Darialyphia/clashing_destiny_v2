<script setup lang="ts">
import FxSprite from './FxSprite.vue';
import { useBattleStage } from './useBattleStage';
import { sheetOf, useVfx } from './useVfx';

/** The effects of the cards. They are in the board, under the numbers of its units. */
const { scale } = defineProps<{
  /** the one of the units */
  scale: number;
}>();

/** The effects are made for units that are drawn as large as them: it's the `sprite-scale` of BoardSpace. */
const SIZE = 1.5;

const { unit } = useBattleStage();
const { shown, remove } = useVfx();
const pixel = computed(() => SIZE * scale * unit.value);
</script>

<template>
  <FxSprite
    v-for="effect in shown"
    :key="effect.key"
    class="card-effect"
    :class="{ 'is-behind': effect.behind }"
    :style="{
      left: `${effect.position.x + (effect.offset?.x ?? 0) * pixel}px`,
      top: `${effect.position.y - (effect.offset?.y ?? 0) * pixel}px`
    }"
    :sheet="sheetOf(effect)"
    :animation="effect.animation"
    :pixel="pixel"
    :look="effect"
    @end="remove(effect.key)"
  />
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
