<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { Icon } from '@iconify/vue';
import { useIntersectionObserver } from '@vueuse/core';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import type { CardChangeSummary as Summary } from '../card-change-summary';
import CardChangeSummary from './CardChangeSummary.vue';

const { before, after, summary } = defineProps<{
  before: CardBlueprint;
  after: CardBlueprint;
  summary: Summary;
}>();

// cards are slow to render, and a day can have dozens of them: only render those that have been scrolled to
const cards = useTemplateRef('cards');
const areCardsRendered = ref(false);
const { stop } = useIntersectionObserver(cards, entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  areCardsRendered.value = true;
  stop();
});
</script>

<template>
  <li class="card-change">
    <div ref="cards" class="cards">
      <template v-if="areCardsRendered">
        <div role="group" :aria-label="`${before.name}, before`">
          <BlueprintCard :blueprint="before" :is-tilt-enabled="false" />
        </div>
        <Icon icon="radix-icons:arrow-right" class="arrow" aria-hidden="true" />
        <div role="group" :aria-label="`${after.name}, after`">
          <BlueprintCard :blueprint="after" :is-tilt-enabled="false" />
        </div>
      </template>
    </div>
    <CardChangeSummary :summary="summary" />
  </li>
</template>

<style scoped lang="postcss">
.card-change {
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
}

.cards {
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
