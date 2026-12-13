<script setup lang="ts">
import { provideCollectionPage } from './useCollectionPage';
import { provideDeckCardDrag } from './useDeckCardDrag';
import Collection from './Collection.vue';
import CollectionFilters from './CollectionFilters.vue';
import CraftingSidebar from './CraftingSidebar.vue';
import BackButton from '@/shared/components/BackButton.vue';
import { useResponsive } from '@/shared/composables/useResponsive';

definePage({
  name: 'CollectionCards',
  path: '/client/collection/cards',
  meta: {
    wrapperClass: 'page-blur'
  }
});

const collection = provideCollectionPage('cards');
const { cardScale } = collection;
// the collection cards need it, though no deck is edited here so none can be dragged
provideDeckCardDrag(collection);

const { isSmallViewport } = useResponsive();
</script>

<template>
  <div class="page" :style="{ '--card-scale': cardScale[0] }">
    <CollectionFilters
      v-if="!isSmallViewport"
      class="collection-header"
      :back-to="{ name: 'Collection' }"
    />

    <Collection />

    <aside class="right-sidebar surface">
      <CraftingSidebar />
      <BackButton v-if="isSmallViewport" :to="{ name: 'Collection' }" />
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
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  overflow: hidden;
  grid-row: 1 / -1;
  grid-column: 2;
  transition: translate 0.75s var(--ease-bounce-2) 0.4s;
  @starting-style {
    translate: 100% 0;
  }
  @screen lt-lg {
    padding-inline: var(--size-3);
  }

  > :first-child {
    flex: 1;
    min-height: 0;
  }
}
</style>
