<script setup lang="ts">
import BattleCard from './BattleCard.vue';
import { useBattleStage } from './useBattleStage';
import { useCardPlay } from './useCardPlay';

/** A card that was dropped but needs more targets: it stays at the side until they are picked. */
const { unit, isPhone } = useBattleStage();
const { waiting } = useCardPlay();
const scale = computed(() => (isPhone.value ? 0.78 : 1.2));
</script>

<template>
  <Transition name="waiting">
    <div v-if="waiting" class="waiting" data-waiting>
      <BattleCard
        :face="waiting.face"
        :style="{ '--pixel-scale': scale * unit }"
      />
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
.waiting {
  position: absolute;
  z-index: 5;
  left: calc(var(--safe-left) + var(--u) * 20);
  top: calc(var(--u) * 690);
  translate: 0 -50%;
  pointer-events: none;
  filter: drop-shadow(0 0 calc(var(--u) * 4) #a9efff)
    drop-shadow(0 0 calc(var(--u) * 14) #35d6ff);
  .is-phone & {
    left: calc(var(--safe-left) + var(--u) * 5);
    top: 50%;
    filter: drop-shadow(0 0 calc(var(--u) * 2) #a9efff)
      drop-shadow(0 0 calc(var(--u) * 7) #35d6ff);
  }
}
.waiting-enter-active,
.waiting-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.2s var(--ease-out-3);
}
.waiting-enter-from,
.waiting-leave-to {
  opacity: 0;
  transform: translateX(-60%);
}
</style>
