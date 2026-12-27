<script setup lang="ts">
import { useHomeRoute } from '@/shared/composables/useHomeRoute';

/** The end of a mission, on the redesigned game screen. */
const { hasWon, nextMission, isRetrying } = defineProps<{
  hasWon: boolean;
  nextMission?: string;
  isRetrying: boolean;
}>();
const emit = defineEmits<{ retry: [] }>();
const home = useHomeRoute();
</script>

<template>
  <section class="client-v2 end">
    <h1>{{ hasWon ? 'Mission complete!' : 'Mission failed' }}</h1>
    <RouterLink
      v-if="hasWon && nextMission"
      class="btn is-main px-cut"
      :to="{ name: 'TutorialMission', params: { id: nextMission } }"
    >
      Next mission
    </RouterLink>
    <button
      v-if="!hasWon"
      class="btn is-main px-cut"
      :disabled="isRetrying"
      @click="emit('retry')"
    >
      Try again
    </button>
    <RouterLink class="btn px-cut" :to="home">Main menu</RouterLink>
  </section>
</template>

<style scoped lang="postcss">
.end {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 1rem;
  font-size: 1.4rem;
  background: none;
}
h1 {
  font-size: clamp(2.6rem, 11vh, 5rem);
}
</style>
