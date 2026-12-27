<script setup lang="ts">
import { useResizeObserver, useTimeout } from '@vueuse/core';
import { useVirtualizer } from '@tanstack/vue-virtual';
import type { PoolCard } from './card-pool';

/** The cards, as many per row as fit. Only the rows near the screen exist. */
const { cards, cardScale } = defineProps<{
  cards: PoolCard[];
  cardScale: number;
}>();
defineSlots<{ default(props: { card: PoolCard }): unknown }>();

const scroller = useTemplateRef('scroller');
const list = useTemplateRef('list');

// the CSS decides of the layout: it is read from there
const layout = shallowRef({ columns: 0, rowHeight: 0, gap: 0 });
const readLayout = () => {
  if (!list.value) return;
  const style = getComputedStyle(list.value);
  layout.value = {
    columns: style.gridTemplateColumns.split(' ').length,
    rowHeight: parseFloat(style.gridAutoRows),
    gap: parseFloat(style.rowGap)
  };
};
useResizeObserver(scroller, readLayout);
watch(() => cardScale, readLayout, { flush: 'post' });

const virtualizer = useVirtualizer(
  computed(() => {
    const { columns, rowHeight, gap } = layout.value;
    return {
      // nothing until the layout is known
      count: columns && Math.ceil(cards.length / columns),
      getScrollElement: () => scroller.value,
      estimateSize: () => rowHeight,
      gap,
      overscan: 1
    };
  })
);
// it remembers the heights of the rows
watch(layout, () => virtualizer.value.measure());

const height = computed(() => virtualizer.value.getTotalSize());
const shown = computed(() => {
  const rows = virtualizer.value.getVirtualItems();
  if (!rows.length) return { top: 0, first: 0, cards: [] };
  const { columns } = layout.value;
  const first = rows[0].index * columns;
  return {
    top: rows[0].start,
    first,
    cards: cards.slice(first, (rows.at(-1)!.index + 1) * columns)
  };
});

// the cards are dealt when the grid appears, not when they are scrolled to
const LAST_DEALT = 18;
const isDealt = useTimeout(1100);
</script>

<template>
  <div
    ref="scroller"
    class="scroller scroll"
    :style="{ '--pixel-scale': cardScale }"
  >
    <ul
      ref="list"
      class="grid"
      :class="{ 'is-dealing': !isDealt }"
      :style="{ height: `${height}px`, paddingTop: `${shown.top}px` }"
    >
      <li
        v-for="(card, index) in shown.cards"
        :key="card.id"
        :aria-setsize="cards.length"
        :aria-posinset="shown.first + index + 1"
        :style="{ '--i': Math.min(shown.first + index, LAST_DEALT) }"
      >
        <slot :card="card" />
      </li>
    </ul>
  </div>
</template>

<style scoped lang="postcss">
.scroller {
  flex: 1;
  min-height: 0;
  padding: 1.6rem 0.5rem 6rem;
  /* the rows that come and go don't move the others */
  overflow-anchor: none;
  mask: linear-gradient(#0000, #000 1.6rem calc(100% - 5rem), #0000);
}
.grid {
  --caption-height: 2.1rem;
  display: grid;
  box-sizing: border-box;
  /* as many columns as fit */
  grid-template-columns: repeat(
    auto-fill,
    minmax(calc(var(--card-v3-width) * var(--pixel-scale)), 1fr)
  );
  /* every row has the same height: where they are is computed from it */
  grid-auto-rows: calc(
    var(--card-v3-height) * var(--pixel-scale) + var(--caption-height)
  );
  justify-items: center;
  align-content: start;
  gap: 1.2rem 1rem;
  list-style: none;
  > li:hover {
    z-index: 1;
  }
  &.is-dealing > li {
    animation: deal 0.6s var(--spring) backwards;
    animation-delay: calc(var(--i) * 22ms + 60ms);
  }
}
@keyframes deal {
  from {
    opacity: 0;
    transform: translateY(5rem) rotate(4deg) scale(0.85);
  }
}
</style>
