<script setup lang="ts">
import { useRafFn } from '@vueuse/core';
import { useStageBoxes } from '@/game/battle/useDrag';
import { useBattleStage } from '@/game/battle/useBattleStage';
import { useTutorial } from '@/pages/client/tutorial/useTutorial';
import { useGuide } from './useGuide';

/** Where the mana of a turn comes from: the Supply of each card in hand, added up one card after the other. */
const { currentStepTextBox, tutorial } = useTutorial();
const { element: stage } = useBattleStage();
const { boxOf } = useStageBoxes();
const { isAside } = useGuide();

const isShown = computed(
  () => !!currentStepTextBox.value?.showsManaCount && !isAside.value
);
const supplies = computed(() => {
  if (!isShown.value) return [];
  const { hand } = tutorial.value.ctx.game.playerSystem.player1.cardManager;
  return hand.map(({ id, manaSupply }) => ({ id, supply: manaSupply }));
});
const total = computed(() =>
  supplies.value.reduce((sum, { supply }) => sum + supply, 0)
);

/** The cards are still being drawn when a turn starts, and the hand opens on a phone: followed on every frame. */
const places = shallowRef<Record<string, { x: number; y: number }>>({});
useRafFn(() => {
  if (!supplies.value.length) return;
  const now: typeof places.value = {};
  for (const { id } of supplies.value) {
    const card = stage.value?.querySelector(`.hand [data-card="${id}"]`);
    if (!card) continue;
    const { center, top } = boxOf(card);
    now[id] = { x: Math.round(center.x), y: Math.round(top) };
  }
  if (JSON.stringify(now) !== JSON.stringify(places.value)) places.value = now;
});
/** All on one line: the hand is a fan. */
const line = computed(() =>
  Math.min(...Object.values(places.value).map(({ y }) => y))
);
/** Over the middle of the hand: next to it, there is the list of the rules. */
const middle = computed(() => {
  const all = Object.values(places.value).map(({ x }) => x);
  return (Math.min(...all) + Math.max(...all)) / 2;
});
const steps = computed(() => {
  const shown = supplies.value.flatMap(({ id, supply }) => {
    const place = places.value[id];
    return place ? [{ id, supply, x: place.x }] : [];
  });
  return shown.sort((a, b) => a.x - b.x);
});
</script>

<template>
  <div
    v-if="isShown && steps.length === supplies.length && steps.length"
    class="count"
    :style="{ top: `${line}px`, '--steps': steps.length }"
    role="img"
    :aria-label="`${steps.map(({ supply }) => supply).join(' + ')} = ${total} mana`"
  >
    <span
      v-for="({ id, supply, x }, index) in steps"
      :key="id"
      class="outlined supply"
      :style="{ left: `${x}px`, '--at': index }"
    >
      +{{ supply }}
    </span>
    <span
      class="outlined total"
      :style="{ left: `${middle}px`, '--at': steps.length }"
    >
      = {{ total }}
      <i />
    </span>
  </div>
</template>

<style scoped lang="postcss">
.count {
  --size: 44;
  position: absolute;
  z-index: 24;
  left: 0;
  pointer-events: none;
  font:
    900 calc(var(--u) * var(--size)) / 1 'Lato',
    sans-serif;
  color: #ffd76e;
  .is-phone & {
    --size: 26;
  }
}
span {
  --stroke: 8;
  position: absolute;
  bottom: calc(var(--u) * 6);
  translate: -50% 0;
  white-space: nowrap;
  animation: added 0.42s calc(0.3s + var(--at) * 0.32s) var(--ease-out-3) both;
  .is-phone & {
    --stroke: 5;
  }
}
.total {
  display: flex;
  align-items: center;
  gap: 0.2em;
  /* above the supplies */
  bottom: calc(var(--u) * var(--size) * 1.25);
  font-size: 1.4em;
  color: #fff8e4;
  i {
    width: 1.1em;
    aspect-ratio: 1;
    background: url('@/assets/ui/card/v3/mana-cost.png') center / 100% 100%;
    image-rendering: pixelated;
  }
}
@keyframes added {
  from {
    opacity: 0;
    transform: translateY(70%) scale(0.5);
  }
  60% {
    opacity: 1;
    transform: translateY(-12%) scale(1.25);
  }
}
</style>
