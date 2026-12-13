<script setup lang="ts">
import UiTextInput from '@/ui/components/UiTextInput.vue';
import { useCollectionPage } from './useCollectionPage';
import { Icon } from '@iconify/vue';
import UiModal from '@/ui/components/UiModal.vue';
import DeckPoster from '@/card/components/DeckPoster.vue';
import FactionIcon from '@/card/components/FactionIcon.vue';

const { deckBuilder, isDeckCosmeticsOpened } = useCollectionPage();
const isPosterOpened = ref(false);
</script>

<template>
  <div class="flex gap-2 items-center">
    <button class="lt-lg:hidden" @click="isPosterOpened = true">
      <Icon icon="material-symbols:image-outline" class="w-7 h-7 c-primary" />
    </button>
    <UiModal
      v-model:is-opened="isPosterOpened"
      description="deck-poster"
      title="''"
      :style="{
        '--ui-modal-size': 'var(--size-xl)'
      }"
    >
      <DeckPoster
        :main-deck="deckBuilder.mainDeckCards"
        :name="deckBuilder.deck.name"
      />
    </UiModal>
    <FactionIcon
      v-if="deckBuilder.factionId"
      :faction-id="deckBuilder.factionId"
      :size="3"
    />
    <UiTextInput
      v-model="deckBuilder.deck.name"
      class="flex-1"
      placeholder="Deck Name"
    />
    <button
      class="cosmetics-button"
      aria-label="Deck cosmetics"
      title="Deck cosmetics"
      @click="isDeckCosmeticsOpened = true"
    >
      <Icon icon="mdi:palette" />
    </button>
  </div>
</template>

<style scoped lang="postcss">
.cosmetics-button {
  display: grid;
  place-items: center;
  width: 1.75rem;
  aspect-ratio: 1;
  flex-shrink: 0;
  font-size: 1.25rem;
  color: var(--primary);
  background: #000a;
  border: solid 1px currentColor;
  border-radius: var(--radius-round);
  transition: scale 0.15s;

  &:hover {
    scale: 1.15;
  }
}
</style>
