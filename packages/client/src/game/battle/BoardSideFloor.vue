<script setup lang="ts">
import { assets } from '@/assets';
import type { BattleSide } from './battle';
import GroundCanvas from './GroundCanvas.vue';
import GroundMotes from './GroundMotes.vue';
import type { BoardSkin } from './looks';

/** A player's half of the board. Its look is a cosmetic, chosen by that player: nothing else depends on it. */
const { skin, side, isActive, pixel } = defineProps<{
  skin: BoardSkin;
  side: BattleSide;
  /** the player who can act is backlit, the other is in the dark */
  isActive: boolean;
  pixel: number;
}>();
</script>

<template>
  <div
    class="floor"
    :class="[side, { 'is-active': isActive }]"
    :style="{ '--glow': skin.glow }"
  >
    <img
      v-if="skin.image"
      class="picture"
      :src="assets[`boards/${skin.image}.webp`].path"
      alt=""
      draggable="false"
    />
    <GroundCanvas
      v-else-if="skin.ground"
      :ground="skin.ground"
      :pixel="pixel"
      :seed="side === 'mine' ? 3 : 8"
    />
    <i class="shade" />
    <i class="light" />
    <GroundMotes :motes="skin.motes" :pixel="pixel" />
    <i class="dusk" :class="{ 'is-on': !isActive }" />
  </div>
</template>

<style scoped lang="postcss">
.floor {
  position: absolute;
  overflow: clip;
}
.picture {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  image-rendering: pixelated;
}
.shade,
.light {
  position: absolute;
  inset: 0;
}
.shade {
  background: var(--shade);
}
.light {
  opacity: 0;
  mix-blend-mode: screen;
  background: var(--light);
  transition: opacity 0.8s ease;
  .is-active > & {
    opacity: 1;
    animation: breathe 3.2s ease-in-out infinite alternate;
  }
}
@keyframes breathe {
  to {
    opacity: 0.65;
  }
}
@media (prefers-reduced-motion: reduce) {
  .is-active > .light {
    animation: none;
  }
}
</style>
