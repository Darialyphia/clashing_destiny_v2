<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';

/** The cards of a deck by mana cost. Locations have none: they are not counted. */
const { cards } = defineProps<{
  cards: Array<{ blueprint: CardBlueprint; copies: number }>;
}>();

const TOP_COST = 6;
const curve = computed(() => {
  const counts = Array.from({ length: TOP_COST + 1 }, () => 0);
  for (const { blueprint, copies } of cards) {
    if (!('manaCost' in blueprint)) continue;
    counts[Math.min(TOP_COST, blueprint.manaCost)] += copies;
  }
  const highest = Math.max(1, ...counts);
  return counts.map((count, cost) => ({
    count,
    cost: cost === TOP_COST ? `${TOP_COST}+` : cost,
    height: count / highest
  }));
});
</script>

<template>
  <ol class="mana-curve" aria-label="Cards by mana cost">
    <li v-for="bar in curve" :key="bar.cost">
      <span class="count">{{ bar.count || '' }}</span>
      <i :style="{ transform: `scaleY(${bar.height})` }" />
      <span class="cost">{{ bar.cost }}</span>
    </li>
  </ol>
</template>

<style scoped lang="postcss">
.mana-curve {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.3rem;
  list-style: none;
  text-align: center;
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
}
li {
  display: grid;
  grid-template-rows: auto 1fr auto;
  justify-items: center;
}
.count {
  height: 1.3rem;
  font-weight: 900;
}
i {
  width: 100%;
  transform-origin: 50% 100%;
  background: linear-gradient(
    var(--accent),
    color-mix(in srgb, var(--accent) 45%, var(--surface))
  );
  transition: transform 0.6s var(--spring);
}
.cost {
  color: var(--mute);
}
</style>
