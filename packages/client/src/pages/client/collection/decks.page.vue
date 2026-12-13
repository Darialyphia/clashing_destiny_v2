<script setup lang="ts">
import { provideCollectionPage } from './useCollectionPage';
import DeckGrid from './DeckGrid.vue';
import DeckEditor from './DeckEditor.vue';
import Collection from './Collection.vue';
import CollectionFilters from './CollectionFilters.vue';
import DeckCardGhosts from './DeckCardGhosts.vue';
import { provideDeckCardDrag } from './useDeckCardDrag';
import CardDetailsModal from './CardDetailsModal/index.vue';
import { useResponsive } from '@/shared/composables/useResponsive';

definePage({
  name: 'Decks',
  path: '/client/collection/decks',
  meta: {
    wrapperClass: 'page-blur'
  }
});

const collection = provideCollectionPage('decks');
const { isEditingDeck, cardScale } = collection;
const { deckZone, dragged, willDrop } = provideDeckCardDrag(collection);

// the deck editor appears once its sidebar has slid in
const isSidebarContentDisplayed = ref(false);
watch(
  isEditingDeck,
  (isEditing, _, onCleanup) => {
    isSidebarContentDisplayed.value = false;
    if (!isEditing) return;
    const timeout = setTimeout(() => {
      isSidebarContentDisplayed.value = true;
    }, 1000);
    onCleanup(() => clearTimeout(timeout));
  },
  { immediate: true }
);

const { isSmallViewport } = useResponsive();
</script>

<template>
  <DeckGrid v-if="!isEditingDeck" />
  <div v-else class="page" :style="{ '--card-scale': cardScale[0] }">
    <CollectionFilters
      v-if="!isSmallViewport"
      class="collection-header"
      :back-to="{ name: 'Decks' }"
    />

    <Collection />

    <CardDetailsModal />

    <DeckCardGhosts />

    <aside
      ref="deckZone"
      class="right-sidebar surface"
      :class="{
        'drop-target': dragged?.source === 'collection',
        'is-over': dragged?.source === 'collection' && willDrop
      }"
    >
      <DeckEditor v-if="isSidebarContentDisplayed" />
    </aside>
  </div>
</template>

<style scoped lang="postcss">
.page {
  overflow: hidden;
  height: 100dvh;
  pointer-events: auto;
  display: grid;
  grid-template-columns: 1fr 24rem;
  grid-template-rows: auto 1fr;
  transform-style: preserve-3d;
  @screen lt-lg {
    grid-template-columns: 1fr 12rem;
    column-gap: 0;
    grid-template-rows: 1fr;
  }
}

.collection-header {
  grid-row: 1;
  grid-column: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-block: var(--size-3);
  padding-inline: var(--size-5);
  transition: translate 0.75s var(--ease-bounce-2);
  transition-delay: 0.25s;
  @starting-style {
    translate: 0 -100%;
  }
}

.right-sidebar {
  overflow-y: hidden;
  grid-row: 1 / -1;
  grid-column: 2;
  transition:
    translate 0.75s var(--ease-bounce-2) 0.4s,
    filter 0.2s var(--ease-2);
  overflow-x: hidden;
  @starting-style {
    translate: 100% 0;
  }
  @screen lt-lg {
    grid-column: 2;
    padding-inline: var(--size-3);
  }

  &.drop-target {
    filter: drop-shadow(0 0 4px hsl(var(--yellow-5-hsl) / 0.6));
  }
  &.is-over {
    filter: brightness(1.2) drop-shadow(0 0 10px var(--yellow-5));
  }
}
</style>
