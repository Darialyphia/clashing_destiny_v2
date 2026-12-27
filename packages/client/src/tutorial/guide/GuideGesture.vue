<script setup lang="ts">
import type { Nullable } from '@game/shared';
import { useBattleStage } from '@/game/battle/useBattleStage';
import { useHandTuck } from '@/game/battle/useHandTuck';
import { useTutorial } from '@/pages/client/tutorial/useTutorial';
import { useGuide, useTrackedBox } from './useGuide';

/** A pointer that shows what to drag, and where. */
const { currentStepTextBox, tutorial } = useTutorial();
const { unit, isPhone } = useBattleStage();
const { isAside } = useGuide();
const { isOpen: isHandOpen } = useHandTuck();

const gesture = computed(() =>
  isAside.value ? null : currentStepTextBox.value?.gesture
);
const find = (end: 'from' | 'to'): Nullable<HTMLElement> => {
  try {
    return gesture.value?.[end](tutorial.value.ctx);
  } catch {
    // a mission looks for its cards wherever they should be: one of them can be on its way there
    return null;
  }
};
/** the hand has to be opened first */
const isTucked = ref(false);
/** In units: on a phone, a card is pulled up out of the hand first, that hides a part of the board until then. */
const PULL = 120;
const isPulled = ref(false);
const isOnBoard = ref(false);
const from = useTrackedBox(() => {
  const element = find('from');
  const hand = element?.closest('.hand');
  isTucked.value = !!hand && isPhone.value && !isHandOpen.value;
  isPulled.value = !!hand && isPhone.value;
  isOnBoard.value = !!element && !hand;
  return isTucked.value ? hand : element;
});
const to = useTrackedBox(() => find('to'));

// an open hand hides a part of the board
watch([gesture, isOnBoard], ([now, isThere]) => {
  if (now && isThere) isHandOpen.value = false;
});

const places = computed(() => {
  if (!gesture.value || !from.value) return null;
  const end = isTucked.value ? from.value : to.value;
  if (!end) return null;
  const start = from.value.center;
  const by = {
    x: (start.x + end.center.x) / 2,
    y: isPulled.value
      ? start.y - PULL * unit.value
      : (start.y + end.center.y) / 2
  };
  return {
    '--from': `${start.x}px ${start.y}px`,
    '--by': `${by.x}px ${by.y}px`,
    '--to': `${end.center.x}px ${end.center.y}px`
  };
});
</script>

<template>
  <i
    v-if="places"
    class="pointer"
    :class="{ 'is-tap': isTucked }"
    :style="places"
  />
</template>

<style scoped lang="postcss">
.pointer {
  position: absolute;
  z-index: 33;
  left: 0;
  top: 0;
  width: calc(var(--u) * 60);
  aspect-ratio: 1;
  pointer-events: none;
  background: url('@/assets/ui/tutorial-pointer.png') center / 100% 100%;
  filter: drop-shadow(0 0 calc(var(--u) * 5) #ffe066);
  /* the tip of its finger is on what it shows */
  margin-left: calc(var(--u) * -20);
  transform-origin: 33% 0;
  animation: drag 2.2s infinite;
  &.is-tap {
    animation: tap 1.3s infinite ease-in-out;
  }
  .is-phone & {
    width: calc(var(--u) * 36);
    margin-left: calc(var(--u) * -12);
  }
}
@keyframes drag {
  0% {
    translate: var(--from);
    scale: 1.3;
    opacity: 0;
  }
  14% {
    translate: var(--from);
    scale: 1.3;
    opacity: 1;
  }
  26% {
    translate: var(--from);
    scale: 1;
    animation-timing-function: ease-in;
  }
  50% {
    translate: var(--by);
    scale: 1;
    animation-timing-function: ease-out;
  }
  76% {
    translate: var(--to);
    scale: 1;
    opacity: 1;
  }
  88%,
  100% {
    translate: var(--to);
    scale: 1.3;
    opacity: 0;
  }
}
@keyframes tap {
  0%,
  100% {
    translate: var(--from);
    scale: 1.3;
  }
  45%,
  60% {
    translate: var(--from);
    scale: 0.95;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pointer {
    animation: none;
    translate: var(--from);
  }
}
</style>
