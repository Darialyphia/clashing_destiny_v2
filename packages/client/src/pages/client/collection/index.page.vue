<script setup lang="ts">
import BackButton from '@/shared/components/BackButton.vue';
import PageTitle from '@/shared/components/PageTitle.vue';
import SelectableSounds from '@/shared/components/SelectableSounds.vue';

definePage({
  name: 'Collection',
  path: '/client/collection',
  meta: {
    wrapperClass: 'page-blur'
  }
});

// links made before the Decks page existed open a deck from here
const route = useRoute();
const router = useRouter();
if (route.query.deck) {
  router.replace({ name: 'Decks', query: route.query });
}
</script>

<template>
  <div class="page">
    <BackButton class="absolute top-10 left-8 lt-lg:top-3 lt-lg:left-0" />

    <div class="page-container">
      <PageTitle title="Collection" />

      <div class="options">
        <SelectableSounds>
          <RouterLink
            :to="{ name: 'CollectionCards' }"
            class="option surface-transparent cards"
          >
            <h2 class="option-title dual-text" data-text="Cards">Cards</h2>
          </RouterLink>
        </SelectableSounds>

        <SelectableSounds>
          <RouterLink
            :to="{ name: 'Decks' }"
            class="option surface-transparent decks"
          >
            <h2 class="option-title dual-text" data-text="Decks">Decks</h2>
          </RouterLink>
        </SelectableSounds>
      </div>
    </div>
  </div>
</template>

<style lang="postcss" scoped>
.page {
  min-height: 100dvh;
  background: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
  padding-top: var(--size-10);
  @screen lt-lg {
    padding-top: var(--size-3);
  }
}

.page-container {
  text-align: center;
  display: grid;
  place-items: center;
  width: 100vw;
}

.options {
  display: flex;
  justify-content: center;
  gap: var(--size-8);
  @screen lt-lg {
    gap: var(--size-4);
  }
}

.option {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  width: var(--size-sm);
  aspect-ratio: 3 / 4;
  padding: var(--size-6);
  background-image:
    linear-gradient(to bottom, transparent 55%, black), var(--bg);
  background-size: cover;
  background-position: center;
  image-rendering: pixelated;
  transition:
    scale 0.2s ease,
    opacity 0.2s ease,
    filter 0.2s ease;
  transition-delay: calc(0.05s * sibling-index());
  @starting-style {
    scale: 1.5;
    opacity: 0;
  }
  @screen lt-lg {
    width: var(--size-13);
    padding: var(--size-3);
  }

  &:hover,
  &:focus-visible {
    filter: brightness(1.5);
  }

  &.cards {
    --bg: url('@/assets/ui/collection-hub-cards.png');
  }
  &.decks {
    --bg: url('@/assets/ui/collection-hub-decks.png');
  }
}

.option-title {
  font-size: var(--font-size-7);
  font-weight: var(--font-weight-7);
  color: transparent;
  paint-order: stroke fill;
  @screen lt-lg {
    font-size: var(--font-size-5);
  }
}
</style>
