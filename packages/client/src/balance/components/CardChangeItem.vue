<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { Icon } from '@iconify/vue';
import { useIntersectionObserver } from '@vueuse/core';
import BlueprintCard from '@/card/components/BlueprintCard.vue';

const { before, after } = defineProps<{
  before: CardBlueprint;
  after: CardBlueprint;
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
  <li ref="root" class="card-change">
    <template v-if="isRendered">
      <div role="group" :aria-label="`${before.name}, before`">
        <BlueprintCard :blueprint="before" :is-tilt-enabled="false" />
      </div>
      <Icon icon="radix-icons:arrow-right" class="arrow" aria-hidden="true" />
      <div role="group" :aria-label="`${after.name}, after`">
        <BlueprintCard :blueprint="after" :is-tilt-enabled="false" />
      </div>
    </template>
  </li>
</template>

<style scoped lang="postcss">
.card-change {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--size-2);
  /* same height before the cards are rendered */
  height: calc(var(--card-v3-height) * var(--pixel-scale));
}

.arrow {
  flex-shrink: 0;
  font-size: var(--font-size-5);
  color: var(--primary);
}
</style>
