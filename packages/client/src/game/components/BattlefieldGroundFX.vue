<script setup lang="ts">
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { isDefined } from '@game/shared';
import { gameStateRef } from '../composables/gameStateRef';

/** what the effects given to a battlefield do to its ground, for as long as they last */
const { battlefield } = defineProps<{
  battlefield: PlayerViewModel['leftBattlefield'];
}>();

const hasEffect = (modifierType: string) =>
  battlefield.locationCard?.modifiers.some(
    modifier => isDefined(modifier) && modifier.modifierType === modifierType
  ) ?? false;

const isShattered = gameStateRef(() => hasEffect('tremor'));
const isSnowedIn = gameStateRef(() => hasEffect('blinding-snowstorm'));
</script>

<template>
  <div
    class="battlefield-ground"
    :class="{
      'is-right': battlefield.zone === CARD_LOCATIONS.RIGHT_BATTLEFIELD
    }"
    aria-hidden="true"
  >
    <!-- the cracks go over the snow, so that both can be seen at once -->
    <div v-if="isSnowedIn" class="snowstorm" />
    <div v-if="isShattered" class="tremor" />
  </div>
</template>

<style scoped lang="postcss">
/* the size of the grass on the board's background */
.battlefield-ground {
  position: absolute;
  width: 456px;
  height: 308px;
  pointer-events: none;

  /* the Locations are both on the side of the middle of the board */
  &.is-right {
    scale: -1 1;
  }

  > * {
    position: absolute;
    inset: 0;
    background-size: 456px 308px;
    image-rendering: pixelated;
  }
}

/* split open from under the Location */
.tremor {
  background-image:
    url('@/assets/fx/battlefield/tremor-magma.png'),
    url('@/assets/fx/battlefield/tremor.png');
}

.snowstorm {
  overflow: hidden;
  background-image: url('@/assets/fx/battlefield/snowstorm.png');

  /* flakes blown over the snow: one more tile on each axis, to loop seamlessly */
  &::after {
    content: '';
    position: absolute;
    top: -308px;
    left: 0;
    width: 912px;
    height: 616px;
    background-image: url('@/assets/fx/battlefield/snowstorm-wind.png');
    background-size: 456px 308px;
    image-rendering: pixelated;
    animation: snowstorm-wind 5s linear infinite;
  }
}

@keyframes snowstorm-wind {
  to {
    translate: -456px 308px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .snowstorm::after {
    animation: none;
  }
}
</style>
