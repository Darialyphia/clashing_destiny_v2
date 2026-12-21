<script setup lang="ts">
import { useCollectionPage } from './useCollectionPage';
import CollectionCard from './CollectionCard.vue';
import { useElementSize } from '@vueuse/core';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { domToPng } from 'modern-screenshot';

const { cards, viewMode, isLoading, deckFactionId } = useCollectionPage();

const scroller = useTemplateRef<HTMLDivElement>('scroller');
const sizer = useTemplateRef<HTMLDivElement>('sizer');
const probeRow = useTemplateRef<HTMLUListElement>('probe-row');
const probeCard = useTemplateRef<HTMLLIElement>('probe-card');

// Card size depends on CSS (card scale, view mode, breakpoints), so rather than
// duplicating that logic here we measure a hidden row holding a single card.
const { width: listWidth } = useElementSize(sizer);
const { width: cardWidth } = useElementSize(probeCard, undefined, {
  box: 'border-box'
});
const { height: rowHeight } = useElementSize(probeRow, undefined, {
  box: 'border-box'
});

const isMeasured = computed(
  () => listWidth.value > 0 && cardWidth.value > 0 && rowHeight.value > 0
);

// Same column count `repeat(auto-fill, minmax(cardWidth, 1fr))` would produce
const columns = computed(() => {
  if (!isMeasured.value) return 1;
  return Math.max(1, Math.floor((listWidth.value + 0.5) / cardWidth.value));
});

const rows = computed(() => {
  const result: (typeof cards.value)[] = [];
  for (let i = 0; i < cards.value.length; i += columns.value) {
    result.push(cards.value.slice(i, i + columns.value));
  }
  return result;
});

const virtualizer = useVirtualizer(
  computed(() => {
    const size = rowHeight.value;
    return {
      // render nothing until we know the geometry, otherwise every row has a
      // size of 0 and they would all be considered visible
      count: isMeasured.value ? rows.value.length : 0,
      getScrollElement: () => scroller.value,
      estimateSize: () => size,
      // the list starts below the scroller's padding-top
      scrollMargin: sizer.value?.offsetTop ?? 0,
      // scrolling to a row keeps that padding above it, like the first row
      scrollPaddingStart: sizer.value?.offsetTop ?? 0,
      overscan: 2
    };
  })
);

// row sizes are cached by the virtualizer, flush them when the geometry changes
watch([rowHeight, columns], () => {
  virtualizer.value.measure();
});

// when a deck is opened, start the collection at the first card of its faction.
// Done once: the player is free to scroll away afterwards. Runs after render so
// the virtualizer already knows about the rows.
const stopScrollToDeckFaction = watch(
  [isMeasured, deckFactionId, cards],
  () => {
    if (!isMeasured.value || !deckFactionId.value) return;
    stopScrollToDeckFaction();
    const index = cards.value.findIndex(
      ({ card }) =>
        'factionId' in card && card.factionId === deckFactionId.value
    );
    if (index === -1) return;
    // 'auto' jumps instantly, the scroller has no CSS scroll-behavior
    virtualizer.value.scrollToIndex(Math.floor(index / columns.value), {
      align: 'start',
      behavior: 'auto'
    });
  },
  // no `immediate`: nothing is measured before mount anyway
  { flush: 'post' }
);

const virtualRows = computed(() => virtualizer.value.getVirtualItems());
const totalSize = computed(() => virtualizer.value.getTotalSize());

const screenshot = async (id: string, e: MouseEvent) => {
  const card = (e.target as HTMLElement)
    .closest('li')
    ?.querySelector('.card-front') as HTMLElement;
  const png = await domToPng(card, {
    backgroundColor: 'transparent'
  });
  const a = document.createElement('a');
  a.href = png;
  a.download = `${id}.png`;
  a.click();
};

const isDev = import.meta.env.DEV;
</script>

<template>
  <Transition
    mode="out-in"
    :appear="false"
    class="h-full overflow-hidden fancy-scrollbar pl-9"
  >
    <div v-if="isLoading" class="h-full flex items-center justify-center"></div>
    <div v-else-if="cards.length" class="h-full relative">
      <div
        ref="scroller"
        class="scroller fancy-scrollbar h-full overflow-auto"
        id="collection-cards"
        :class="viewMode"
      >
        <ul ref="probe-row" class="row probe" aria-hidden="true">
          <li ref="probe-card" />
        </ul>

        <div ref="sizer" class="sizer" :style="{ height: `${totalSize}px` }">
          <!--
            rows are placed with `top` rather than `transform`: a transform creates a stacking
            context per row and breaks the z-index bump CardDetailsModal applies to the card's <li>
          -->
          <ul
            v-for="row in virtualRows"
            :key="row.key as number"
            class="row"
            :style="{
              top: `${row.start - virtualizer.options.scrollMargin}px`,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`
            }"
          >
            <li
              v-for="card in rows[row.index]"
              :key="card.id"
              :data-collection-card-id="card.id"
            >
              <CollectionCard :card="card" />
              <button
                v-if="isDev"
                @click="screenshot(card.id, $event)"
                class="screenshot-button"
              >
                Screenshot
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div id="collection-card-details-portal" />
    </div>
    <p v-else class="text-center">No cards found.</p>
  </Transition>
</template>

<style scoped lang="postcss">
.scroller {
  position: relative;
  overflow-x: hidden;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch; /* Enable smooth scrolling on iOS */
  padding-inline: var(--size-4);
  padding-bottom: var(--size-4);
  padding-top: var(--size-6);
  @screen lt-lg {
    padding-inline-end: 0;
    padding-bottom: 0;
  }
}

.sizer {
  position: relative;
  width: 100%;
}

.row {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  display: grid;
  justify-items: center;
  /* row gap of the old grid, kept inside the row so the measured row height includes it */
  padding-bottom: var(--size-8);

  li {
    --pixel-scale: var(--card-scale);
    position: relative;
    transform-style: preserve-3d;
    perspective: 700px;
    perspective-origin: center;
    isolation: isolate;
    width: calc(var(--card-v3-width) * var(--pixel-scale));
    height: calc(var(--card-v3-height) * var(--pixel-scale));
  }

  @screen lt-lg {
    li {
      width: calc(var(--card-small-width) * var(--pixel-scale));
      aspect-ratio: var(--card-small-ratio);
    }
  }
}

.scroller.compact .row li {
  width: calc(var(--card-small-width) * var(--pixel-scale));
  aspect-ratio: var(--card-small-ratio);
}

.probe {
  visibility: hidden;
  pointer-events: none;
  width: auto;
}

.card:not(.disabled):hover {
  cursor: url('@/assets/ui/cursor-hover.png'), auto;
}

.v-enter-active,
.v-leave-active {
  transition: opacity 0.5s var(--ease-3);
}

.v-enter-from,
.v-leave-to {
  opacity: 0;
}

.screenshot-button {
  position: absolute;
  bottom: 0px;
  opacity: 0;
  font-size: 10px;
  padding-block: var(--size-2);
  &:hover {
    opacity: 1;
  }
}
</style>
