<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { Icon } from '@iconify/vue';
import type { CardChangeSummary as Summary } from '../card-change-summary';
import CardChangeSummary from './CardChangeSummary.vue';
import LazyCard from './LazyCard.vue';

const { before, after, summary } = defineProps<{
  before: CardBlueprint;
  after: CardBlueprint;
  summary: Summary;
}>();
</script>

<template>
  <li class="card-change">
    <div class="cards">
      <LazyCard :blueprint="before" :label="`${before.name}, before`" />
      <Icon icon="radix-icons:arrow-right" class="arrow" aria-hidden="true" />
      <LazyCard :blueprint="after" :label="`${after.name}, after`" />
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
}

.arrow {
  flex-shrink: 0;
  font-size: var(--font-size-5);
  color: var(--primary);
}
</style>
