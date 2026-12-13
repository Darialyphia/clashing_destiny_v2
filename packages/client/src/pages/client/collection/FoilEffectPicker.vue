<script setup lang="ts">
import UiModal from '@/ui/components/UiModal.vue';
import FoilEffectOptions from './FoilEffectOptions.vue';
import { useCollectionPage } from './useCollectionPage';

const { deckBuilder, foilEffectCardId } = useCollectionPage();

const isOpened = computed({
  get: () => !!foilEffectCardId.value,
  set: () => {
    foilEffectCardId.value = null;
  }
});

const card = computed(() =>
  deckBuilder.value.mainDeckCards.find(
    card => card.meta.cardId === foilEffectCardId.value
  )
);

const title = computed(() =>
  card.value ? `Foil effect of ${card.value.blueprint.name}` : 'Foil effect'
);
const subtitle = 'It only changes this card, in this deck.';
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    :title="title"
    :description="subtitle"
    :style="{ '--ui-modal-size': 'var(--size-lg)' }"
  >
    <div class="foil-effect-picker surface fancy-scrollbar">
      <h2>{{ title }}</h2>
      <p class="subtitle">{{ subtitle }}</p>

      <FoilEffectOptions
        v-if="foilEffectCardId"
        :card-id="foilEffectCardId"
        @selected="isOpened = false"
      />
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.foil-effect-picker {
  padding: var(--size-6);
  max-height: 90dvh;
  overflow-y: auto;

  h2 {
    font-size: var(--font-size-4);
  }
}

.subtitle {
  margin-block: var(--size-1) var(--size-5);
  color: var(--text-2);
}
</style>
