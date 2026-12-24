<script setup lang="ts">
import type { CardChangeSummary } from '../card-change-summary';

const { summary } = defineProps<{ summary: CardChangeSummary }>();
</script>

<template>
  <div class="card-change-summary">
    <ul v-if="summary.stats.length" class="stats">
      <li v-for="stat in summary.stats" :key="stat.label">
        <span class="label">{{ stat.label }}</span>
        {{ stat.before }} →
        <strong>{{ stat.after }}</strong>
      </li>
    </ul>

    <p v-for="(parts, index) in summary.texts" :key="index">
      <template v-for="(part, partIndex) in parts" :key="partIndex">
        <del v-if="part.type === 'removed'">{{ part.text }}</del>
        <ins v-else-if="part.type === 'added'">{{ part.text }}</ins>
        <template v-else>{{ part.text }}</template>
      </template>
    </p>
  </div>
</template>

<style scoped lang="postcss">
.card-change-summary {
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
  padding-inline: var(--size-3);
  text-align: center;
  font-size: var(--font-size-1);
  line-height: var(--font-lineheight-3);
}

.stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: var(--size-5);
}

.label {
  color: var(--text-2);
}

/* not red and green: a removed or added text can be a buff as well as a nerf */
del {
  opacity: 0.6;
}

strong,
ins {
  color: var(--primary);
  font-weight: var(--font-weight-6);
  text-decoration: none;
}
</style>
