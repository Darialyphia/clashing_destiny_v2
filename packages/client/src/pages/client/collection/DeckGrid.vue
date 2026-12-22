<script setup lang="ts">
import { Icon } from '@iconify/vue';
import BackButton from '@/shared/components/BackButton.vue';
import PageTitle from '@/shared/components/PageTitle.vue';
import SelectableSounds from '@/shared/components/SelectableSounds.vue';
import PlayerDeckCard from '@/player/components/PlayerDeckCard.vue';
import FactionPicker from './FactionPicker.vue';
import ImportDeckModal from './ImportDeckModal.vue';
import { useCollectionPage } from './useCollectionPage';

const { decks, createDeck, editDeck, isLoading } = useCollectionPage();

// a deck's faction is chosen once, before any card can be added
const isFactionPickerOpened = ref(false);
const isImportModalOpened = ref(false);
</script>

<template>
  <div class="decks-page">
    <BackButton
      class="absolute top-10 left-8 lt-lg:top-3 lt-lg:left-0"
      :to="{ name: 'Collection' }"
    />

    <main class="container">
      <div>
        <PageTitle title="Decks" />
      </div>

      <p v-if="isLoading" class="text-center text-4">Loading decks...</p>
      <ul v-else class="deck-grid fancy-scrollbar">
        <li v-for="deck in decks" :key="deck.id">
          <SelectableSounds>
            <PlayerDeckCard
              :deck="deck"
              :card-skin-id="deck.cardSkinId ?? undefined"
              @click="editDeck(deck.id)"
            />
          </SelectableSounds>
        </li>
        <li>
          <SelectableSounds>
            <button class="new-deck" @click="isFactionPickerOpened = true">
              <Icon icon="mdi:plus" class="new-deck-icon" />
              <span class="new-deck-label">New deck</span>
            </button>
          </SelectableSounds>
        </li>
        <li>
          <SelectableSounds>
            <button class="new-deck" @click="isImportModalOpened = true">
              <Icon icon="mdi:import" class="new-deck-icon" />
              <span class="new-deck-label">Import deck</span>
            </button>
          </SelectableSounds>
        </li>
      </ul>
    </main>

    <FactionPicker
      v-model:is-opened="isFactionPickerOpened"
      @select="createDeck"
    />
    <ImportDeckModal v-model:is-opened="isImportModalOpened" />
  </div>
</template>

<style scoped lang="postcss">
.decks-page {
  height: 100dvh;
  background: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
  padding-top: var(--size-10);
  @screen lt-lg {
    padding-top: var(--size-3);
  }
}

.container {
  height: 100%;
  max-width: var(--size-xl);
  margin: 0 auto;
  display: grid;
  grid-template-rows: auto 1fr;
  overflow: hidden;
}

.deck-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, calc(113px * 2));
  justify-content: center;
  align-content: start;
  gap: var(--size-6) var(--size-5);
  padding: var(--size-4) var(--size-4) var(--size-10);
  overflow-y: auto;

  li {
    transition:
      opacity 0.3s var(--ease-2),
      translate 0.3s var(--ease-2),
      filter 0.2s var(--ease-2);
    transition-delay: calc(0.04s * sibling-index());
    @starting-style {
      opacity: 0;
      translate: 0 12px;
    }

    &:hover {
      filter: brightness(1.2) drop-shadow(0 0 0.25rem var(--primary));
    }
  }
}

.new-deck {
  position: relative;
  width: calc(113px * 2);
  height: calc(141px * 2);
  background: url(@/assets/ui/card/v3/deck.png);
  background-size: cover;
  transition: filter 0.2s var(--ease-2);
}

.new-deck-icon {
  position: absolute;
  top: 70px;
  left: 50%;
  translate: -50% 0;
  font-size: 4rem;
  color: var(--primary);
}

/* on the name strip, like a deck's name */
.new-deck-label {
  position: absolute;
  bottom: 62px;
  left: 50%;
  translate: -50% 0;
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
  white-space: nowrap;
  -webkit-text-stroke: 4px black;
  paint-order: stroke fill;
}
</style>
