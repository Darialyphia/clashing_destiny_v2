<script setup lang="ts">
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { isDefined } from '@game/shared';
import { gameStateRef } from '../composables/gameStateRef';

/** the cracked ground of a battlefield that hurts the minions moving there, for as long as it does */
const { battlefield } = defineProps<{
  battlefield: PlayerViewModel['leftBattlefield'];
}>();

const isShattered = gameStateRef(
  () =>
    battlefield.locationCard?.modifiers.some(
      modifier => isDefined(modifier) && modifier.modifierType === 'tremor'
    ) ?? false
);
</script>

<template>
  <div
    v-if="isShattered"
    class="battlefield-tremor"
    :class="{
      'is-right': battlefield.zone === CARD_LOCATIONS.RIGHT_BATTLEFIELD
    }"
    aria-hidden="true"
  />
</template>

<style scoped lang="postcss">
/* the size of the grass on the board's background, split open from under the Location */
.battlefield-tremor {
  position: absolute;
  width: 456px;
  height: 308px;
  pointer-events: none;
  background-image:
    url('@/assets/fx/battlefield/tremor-magma.png'),
    url('@/assets/fx/battlefield/tremor.png');
  background-size: 100% 100%;
  image-rendering: pixelated;

  /* the Locations are both on the side of the middle of the board */
  &.is-right {
    scale: -1 1;
  }
}
</style>
