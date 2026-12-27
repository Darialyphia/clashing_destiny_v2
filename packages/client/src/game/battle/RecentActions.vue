<script setup lang="ts">
import RecentAction from './RecentAction.vue';
import { useBattleLog } from './useBattleLog';

/** The last things that were done with a card, the latest one first. */
const { count } = defineProps<{ count: number; size: number }>();
const { recent } = useBattleLog();
</script>

<template>
  <TransitionGroup
    tag="ul"
    name="recent"
    class="recent-actions"
    aria-label="Last actions"
  >
    <li v-for="entry in recent.slice(0, count)" :key="entry.id">
      <RecentAction :entry="entry" :size="size" />
    </li>
  </TransitionGroup>
</template>

<style scoped lang="postcss">
.recent-actions {
  position: relative;
  display: flex;
  gap: calc(var(--u) * 10);
}
.recent-move,
.recent-enter-active {
  transition:
    transform 0.25s var(--ease-out-3),
    opacity 0.2s ease;
}
.recent-enter-from {
  opacity: 0;
  transform: scale(1.6);
}
.recent-leave-active {
  position: absolute;
  opacity: 0;
}
</style>
