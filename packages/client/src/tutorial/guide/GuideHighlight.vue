<script setup lang="ts">
import { useBattleStage } from '@/game/battle/useBattleStage';
import { useHandTuck } from '@/game/battle/useHandTuck';
import { useTutorial } from '@/pages/client/tutorial/useTutorial';
import { useGuide, useTrackedBox } from './useGuide';

/** What the mission talks about, with the rest in the dark. */
const { client } = useTutorial();
const { unit, isPhone } = useBattleStage();
const { isAside } = useGuide();
const { isOpen: isHandOpen } = useHandTuck();

const element = computed(() => client.value.ui.highlightedElement);
const box = useTrackedBox(() => element.value);
const margin = computed(() => (isPhone.value ? 4 : 12) * unit.value);

// a card can't be read in a hand that is tucked, and an open one hides a part of the board
watch(
  element,
  now => {
    if (now) isHandOpen.value = !!now.closest('.hand');
  },
  { immediate: true }
);
</script>

<template>
  <Transition name="light">
    <i
      v-if="box && element && !isAside"
      class="light"
      :style="{
        left: `${box.left - margin}px`,
        top: `${box.top - margin}px`,
        width: `${box.right - box.left + margin * 2}px`,
        height: `${box.bottom - box.top + margin * 2}px`
      }"
    />
  </Transition>
</template>

<style scoped lang="postcss">
.light {
  position: absolute;
  z-index: 22;
  pointer-events: none;
  border-radius: calc(var(--u) * 8);
  box-shadow:
    0 0 0 calc(var(--step) * 0.7) var(--gold),
    0 0 calc(var(--u) * 22) calc(var(--u) * 6) #ffc65c99,
    0 0 0 calc(var(--u) * 2400) #0d0a118c;
  animation: pulse 1.6s infinite ease-in-out;
}
@keyframes pulse {
  50% {
    box-shadow:
      0 0 0 calc(var(--step) * 1.1) #ffe9ad,
      0 0 calc(var(--u) * 34) calc(var(--u) * 12) #ffc65ccc,
      0 0 0 calc(var(--u) * 2400) #0d0a118c;
  }
}
.light-enter-active,
.light-leave-active {
  transition: opacity 0.25s ease;
}
.light-enter-from,
.light-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .light {
    animation: none;
  }
}
</style>
