<script setup lang="ts">
import { Icon } from '@iconify/vue';
import UiModal from '@/ui/components/UiModal.vue';
import CardSpriteThumb from '@/matchmaking/components/CardSpriteThumb.vue';
import { useMyMinions } from '@/card/composables/useMyMinions';
import { getDeckCover, getDefaultDeckCover } from '@/card/deck-cover';
import FoilEffectOptions from './FoilEffectOptions.vue';
import CardSkinOptions from './CardSkinOptions.vue';
import { useCollectionPage } from './useCollectionPage';

const { deckBuilder, isDeckCosmeticsOpened } = useCollectionPage();

const { minions } = useMyMinions(() => deckBuilder.value.factionId);
const defaultCover = computed(() =>
  getDefaultDeckCover(deckBuilder.value.factionId)
);
const covers = computed(() => [
  defaultCover.value,
  ...minions.value.filter(({ id }) => id !== defaultCover.value.id)
]);
const selectedCoverId = computed(() => getDeckCover(deckBuilder.value.deck).id);
const selectCover = (id: string) => {
  // the default cover is stored as none
  deckBuilder.value.setCover(id === defaultCover.value.id ? null : id);
};

const CATEGORIES = [
  { id: 'cover', label: 'Cover', icon: 'mdi:image-frame' },
  { id: 'foil', label: 'Foil effect', icon: 'mdi:star-four-points' },
  { id: 'skin', label: 'Card skin', icon: 'mdi:cards-outline' }
] as const;
const category = ref<(typeof CATEGORIES)[number]['id']>('cover');
</script>

<template>
  <UiModal
    v-model:is-opened="isDeckCosmeticsOpened"
    title="Deck cosmetics"
    description="Choose how this deck looks"
    :style="{ '--ui-modal-size': 'var(--size-xl)' }"
  >
    <div class="deck-cosmetics surface">
      <nav class="categories">
        <h2>Deck cosmetics</h2>
        <button
          v-for="item in CATEGORIES"
          :key="item.id"
          class="category"
          :class="{ selected: category === item.id }"
          :aria-pressed="category === item.id"
          @click="category = item.id"
        >
          <Icon :icon="item.icon" />
          {{ item.label }}
        </button>
      </nav>

      <section class="content fancy-scrollbar">
        <template v-if="category === 'cover'">
          <ul class="cover-options">
            <li v-for="card in covers" :key="card.id">
              <button
                class="cover-option"
                :class="{ selected: selectedCoverId === card.id }"
                :aria-pressed="selectedCoverId === card.id"
                @click="selectCover(card.id)"
              >
                <CardSpriteThumb :blueprint="card" :size="96" />
                <span class="cover-name">{{ card.name }}</span>
              </button>
            </li>
          </ul>
        </template>

        <FoilEffectOptions v-else-if="category === 'foil'" :card-id="null" />
        <CardSkinOptions v-else />
      </section>
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.deck-cosmetics {
  display: grid;
  grid-template-columns: 13rem 1fr;
  height: min(42rem, 90dvh);
  padding: 0;
}

.categories {
  display: flex;
  flex-direction: column;
  gap: var(--size-1);
  /* keeps the divider inside the frame of the modal */
  margin-block: var(--size-4);
  padding: var(--size-1) var(--size-3);
  border-right: solid 1px hsl(var(--color-primary-hsl) / 0.3);

  h2 {
    font-size: var(--font-size-3);
    font-weight: var(--font-weight-7);
    padding-inline: var(--size-2);
    margin-bottom: var(--size-3);
  }
}

.category {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-2);
  font-weight: var(--font-weight-6);
  text-align: left;
  border: solid 1px transparent;
  transition:
    background-color 0.2s,
    border-color 0.2s;

  &:hover,
  &:focus-visible {
    background: hsl(var(--color-primary-hsl) / 0.1);
  }
  &.selected {
    color: var(--primary);
    background: hsl(var(--color-primary-hsl) / 0.15);
    border-color: hsl(var(--color-primary-hsl) / 0.5);
  }
}

.content {
  padding: var(--size-5);
  overflow-y: auto;
}

.cover-options {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: var(--size-3);
}

.cover-option {
  width: 100%;
  height: 100%;
  padding: var(--size-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-1);
  text-align: center;
  background: #0004;
  border: solid 2px hsl(var(--color-primary-hsl) / 0.2);
  transition: border-color 0.2s;

  &:hover,
  &:focus-visible {
    border-color: hsl(var(--color-primary-hsl) / 0.7);
  }
  &.selected {
    border-color: var(--primary);
    box-shadow: inset 0 0 24px -8px var(--primary);
  }
}

.cover-name {
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-7);
  line-height: 1.2;
}
</style>
