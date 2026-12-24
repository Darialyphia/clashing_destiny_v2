<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { useIntersectionObserver } from '@vueuse/core';
import BlueprintCard from '@/card/components/BlueprintCard.vue';

const { blueprint, label } = defineProps<{
  blueprint: CardBlueprint;
  label: string;
}>();

// cards are slow to render, and a day can have dozens of them: only render those that have been scrolled to
const root = useTemplateRef('root');
const isRendered = ref(false);
const { stop } = useIntersectionObserver(root, entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  isRendered.value = true;
  stop();
});
</script>

<template>
  <div ref="root" class="lazy-card" role="group" :aria-label="label">
    <BlueprintCard
      v-if="isRendered"
      :blueprint="blueprint"
      :is-tilt-enabled="false"
    />
  </div>
</template>

<style scoped lang="postcss">
/* same size before the card is rendered */
.lazy-card {
  width: calc(var(--card-v3-width) * var(--pixel-scale));
  height: calc(var(--card-v3-height) * var(--pixel-scale));
}
</style>
