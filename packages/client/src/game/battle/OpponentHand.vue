<script setup lang="ts">
import { isDefined } from '@game/shared';
import type { CardFace } from './battle';
import CardThumb from './CardThumb.vue';
import { useBattleStage } from './useBattleStage';
import { useCardDetails } from './useCardDetails';

/** The backs of the opponent's cards, over the top edge, and what is known of them. */
const {
  count,
  shown = [],
  scale,
  width,
  visible,
  angle = 2.4
} = defineProps<{
  count: number;
  /** the ones that were revealed, at their place in the hand */
  shown?: (CardFace | null)[];
  scale: number;
  /** the room there is for it, in units */
  width: number;
  /** how much of the cards sticks out, in units */
  visible: number;
  /** the most a card leans from the one next to it */
  angle?: number;
}>();

const { unit } = useBattleStage();
const CARD = { width: 127, height: 184 };

const { listenersOf } = useCardDetails();
/** In units: the square at the end of a card that is revealed. */
const thumbSize = computed(() => Math.min(visible - 4, CARD.width * scale - 6));

/** they aren't fanned then, for what is on them to be in sight */
const isShown = computed(() => shown.some(isDefined));
const cards = computed(() => {
  const gaps = Math.max(1, count - 1);
  const step = Math.min(84 * scale, (width - CARD.width * scale) / gaps);
  const lean = isShown.value ? 0 : Math.min(angle, 26 / Math.max(1, count));
  return Array.from({ length: count }, (_, index) => {
    const fromMiddle = index - (count - 1) / 2;
    const y = isShown.value ? 0 : fromMiddle ** 2 * step * -0.02;
    const face = shown[index] ?? null;
    return {
      face,
      listeners: face ? listenersOf(() => ({ face })) : {},
      style: {
        transform: `translate(${fromMiddle * step * unit.value}px, ${y * unit.value}px) rotate(${-fromMiddle * lean}deg)`
      }
    };
  });
});
</script>

<template>
  <div
    class="opponent-hand"
    :aria-label="`${count} cards in their hand`"
    :style="{
      '--card-width': `${CARD.width * scale * unit}px`,
      '--card-height': `${CARD.height * scale * unit}px`,
      '--visible': `${visible * unit}px`
    }"
  >
    <component
      :is="face ? 'button' : 'i'"
      v-for="({ face, style, listeners }, index) in cards"
      :key="index"
      class="back"
      :class="{ 'is-shown': face }"
      :style="style"
      :aria-label="face?.name"
      v-on="listeners"
    >
      <template v-if="face">
        <CardThumb :face="face" :size="thumbSize" />
        <b v-if="face.manaCost !== null">{{ face.manaCost }}</b>
      </template>
    </component>
  </div>
</template>

<style scoped lang="postcss">
.opponent-hand {
  position: absolute;
  top: 0;
  left: 50%;
  .back {
    position: absolute;
    top: calc(var(--visible) - var(--card-height));
    left: calc(var(--card-width) / -2);
    width: var(--card-width);
    height: var(--card-height);
    background: url('@/assets/ui/card/v3/card-back.png') center / 100% 100%;
    image-rendering: pixelated;
    filter: drop-shadow(0 0 calc(var(--u) * 3) #0d0a11aa);
    transition: transform 0.3s var(--ease-out-3);
    animation: drawn 0.35s var(--ease-out-3);
  }
}
.is-shown {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: calc(var(--u) * 6);
  padding-bottom: calc(var(--u) * 3);
  &.back {
    background: #1a1622;
    box-shadow: inset 0 0 0 calc(var(--u) * 2) #a98a55;
  }
  &:hover {
    filter: brightness(1.2);
  }
  b {
    font:
      900 calc(var(--u) * 20) / 1.3 'Lato',
      sans-serif;
    color: #9fd8ff;
  }
}
@keyframes drawn {
  from {
    translate: 0 -60%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .opponent-hand .back {
    animation: none;
  }
}
</style>
