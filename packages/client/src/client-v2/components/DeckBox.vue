<script setup lang="ts">
import { assets } from '@/assets';
import { getCardSkinAssetKey } from '@/card/card-skin-assets';
import PixelSprite from './PixelSprite.vue';
import type { Deck } from '../composables/usePlay';

/** A deck as its owner made it look: its card skin, with its cover standing in front. */
const { deck, size = 1.4 } = defineProps<{
  deck: Pick<Deck, 'name' | 'faction' | 'champion' | 'skinId' | 'problem'>;
  /** screen pixels per pixel of the art, on a 1080p screen */
  size?: number;
}>();

const background = computed(
  () => assets[getCardSkinAssetKey(deck.skinId, 'deck')].css
);
</script>

<template>
  <span
    class="deck-box"
    :class="{ 'is-unfinished': deck.problem }"
    :style="{ '--unit': `${size / 16}rem`, backgroundImage: background }"
  >
    <PixelSprite :id="deck.champion" :size="size" class="champion" />
    <span class="name">{{ deck.name }}</span>
    <img
      :src="assets[`ui/faction-crest-${deck.faction}`].path"
      alt=""
      class="crest"
    />
  </span>
</template>

<style scoped lang="postcss">
/* every length is in pixels of the art */
.deck-box {
  position: relative;
  display: block;
  width: calc(113 * var(--unit));
  height: calc(141 * var(--unit));
  background-size: 100% 100%;
  image-rendering: pixelated;
}
.champion {
  left: 50%;
  top: calc(82 * var(--unit));
  .is-unfinished & {
    filter: grayscale(0.8) brightness(0.6);
  }
}
.name {
  --letters: 10.5;
  position: absolute;
  left: calc(11 * var(--unit));
  right: calc(11 * var(--unit));
  top: calc(95 * var(--unit));
  overflow: hidden;
  font: 700 calc(var(--letters) * var(--unit)) / calc(14 * var(--unit))
    var(--display);
  color: var(--bone);
  text-align: center;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-shadow:
    0 0 calc(2 * var(--unit)) var(--ink),
    0 calc(1 * var(--unit)) 0 var(--ink);
  /* as large as the strip allows on a phone */
  .is-compact & {
    --letters: 13;
  }
}
.crest {
  position: absolute;
  left: 50%;
  bottom: calc(8 * var(--unit));
  height: calc(20 * var(--unit));
  translate: -50%;
}
</style>
