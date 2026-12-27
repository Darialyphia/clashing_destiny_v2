<script setup lang="ts">
import BattleCard from './BattleCard.vue';
import { useBattleFx } from './useBattleFx';
import { useBattleStage } from './useBattleStage';
import { CARD } from './useChoiceRoom';
import { useStageBoxes } from './useDrag';
import { useSpotlight } from './useSpotlight';

/**
 * The card that the opponent plays, or a secret that is revealed, large enough to be read.
 * It's shown where it covers no unit: between the battlefields,
 * or on the left on a phone and with a single battlefield.
 */
const { unit, isPhone } = useBattleStage();
const { card } = useSpotlight();
const scale = computed(() => (isPhone.value ? 1.4 : 2));

/** A secret was already on the board: it grows from there. */
const fx = useBattleFx();
const { boxOf } = useStageBoxes();
const comeFromBoard = (element: Element) => {
  const from = card.value?.from && fx.pointOf(card.value.from);
  if (!from) return;
  const { x, y } = boxOf(element).center;
  const start = `translate(${from.x - x}px, ${from.y - y}px)`;
  fx.animate(
    element,
    [
      { transform: `${start} scale(0.3) rotate(-10deg)` },
      { transform: 'scale(1.06) rotate(2deg)', offset: 0.75 },
      { transform: 'none' }
    ],
    { duration: 420, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }
  );
};
</script>

<template>
  <Transition name="shown" @enter="comeFromBoard">
    <div
      v-if="card"
      :key="card.key"
      class="spotlight"
      :class="[card.side, { 'is-from-board': card.from }]"
    >
      <div class="shown-card" data-spotlight>
        <BattleCard
          v-if="card.face"
          :face="card.face"
          :style="{ '--pixel-scale': scale * unit }"
        />
        <i
          v-else
          class="back"
          :style="{
            width: `${CARD.width * scale * unit}px`,
            height: `${CARD.height * scale * unit}px`
          }"
        />
      </div>
      <p v-if="card.label" class="px-cut plaque">
        <b>{{ card.label }}</b>
      </p>
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
.spotlight {
  position: absolute;
  z-index: 25;
  left: 50%;
  top: var(--seam-at);
  translate: -50% -50%;
  pointer-events: none;
  /* it would hide the only battlefield */
  .is-single > & {
    left: calc(var(--u) * 240);
  }
  .is-phone & {
    left: calc(var(--safe-left) + var(--u) * 6);
    translate: 0 -50%;
  }
}
.shown-card {
  filter: drop-shadow(0 0 calc(var(--u) * 5) #ff8f8f)
    drop-shadow(0 0 calc(var(--u) * 16) #ff3d3d)
    drop-shadow(0 calc(var(--u) * 10) calc(var(--u) * 14) #0d0a11);
  .mine > & {
    filter: drop-shadow(0 0 calc(var(--u) * 5) #a9efff)
      drop-shadow(0 0 calc(var(--u) * 16) #35d6ff)
      drop-shadow(0 calc(var(--u) * 10) calc(var(--u) * 14) #0d0a11);
  }
  .is-phone & {
    filter: drop-shadow(0 0 calc(var(--u) * 2) #ff8f8f)
      drop-shadow(0 0 calc(var(--u) * 8) #ff3d3d);
  }
  .is-phone .mine > & {
    filter: drop-shadow(0 0 calc(var(--u) * 2) #a9efff)
      drop-shadow(0 0 calc(var(--u) * 8) #35d6ff);
  }
}
.back {
  display: block;
  background: url('@/assets/ui/card/v3/card-back.png') center / 100% 100%;
  image-rendering: pixelated;
}
/* over the edge of the card */
.battle .spotlight p {
  position: absolute;
  left: 50%;
  bottom: calc(100% - var(--u) * 14);
  translate: -50% 0;
  margin: 0;
  padding: 0.35em 1.3em;
  white-space: nowrap;
  font: 700 calc(var(--u) * 26) / 1.2 var(--display);
  color: #e6c8ff;
  .is-phone & {
    font-size: calc(var(--u) * 15);
    bottom: calc(100% - var(--u) * 6);
  }
}
b {
  font-weight: inherit;
}

/* it comes from their hand, at the top, and goes to the board */
.shown-enter-active {
  transition:
    opacity 0.12s ease,
    transform 0.32s var(--ease-out-3);
}
.shown-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease-in;
}
.shown-enter-from {
  opacity: 0;
  transform: translateY(-70%) scale(0.4) rotate(-6deg);
}
.is-from-board.shown-enter-from {
  transform: none;
}
.shown-leave-to {
  opacity: 0;
  transform: scale(0.82);
}
@media (prefers-reduced-motion: reduce) {
  .shown-enter-from,
  .shown-leave-to {
    transform: none;
  }
}
</style>
