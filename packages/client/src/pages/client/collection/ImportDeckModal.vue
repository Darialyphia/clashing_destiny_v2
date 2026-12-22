<script setup lang="ts">
import { api } from '@game/api';
import { FACTIONS } from '@game/engine/src/card/factions/factions';
import { sumBy } from 'lodash-es';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import FactionIcon from '@/card/components/FactionIcon.vue';
import { decodeDeckCode, resolveDeckImport } from '@/card/deck-code';
import FancyButton from '@/ui/components/FancyButton.vue';
import UiModal from '@/ui/components/UiModal.vue';
import UiTextInput from '@/ui/components/UiTextInput.vue';
import { useCollectionPage } from './useCollectionPage';

const isOpened = defineModel<boolean>('isOpened', { required: true });

const { importDeck, isCreatingDeck, cardPool } = useCollectionPage();

// not the cards of the collection page: those are filtered
const { data: collection } = useAuthedQuery(api.cards.myCollection, {});

const code = ref('');
watch(isOpened, () => {
  code.value = '';
});

const decoded = computed(() => decodeDeckCode(code.value));
const preview = computed(() => {
  if (!decoded.value || !collection.value) return null;
  return resolveDeckImport(decoded.value, collection.value, cardPool);
});

const error = computed(() => {
  if (!code.value.trim()) return null;
  if (!decoded.value) return 'This deck code is not valid.';
  if (preview.value && !preview.value.factionId) {
    return 'The faction of this deck could not be found.';
  }
  return null;
});

const canImport = computed(
  () => !!preview.value?.factionId && !isCreatingDeck.value
);

const submit = () => {
  if (!canImport.value || !preview.value?.factionId) return;
  const { name, factionId, cards } = preview.value;
  importDeck({ name, factionId, cards });
};
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    title="Import a deck"
    description="Create a deck from a deck code"
    :style="{ '--ui-modal-size': 'var(--size-md)' }"
  >
    <form class="surface" @submit.prevent="submit">
      <h3 class="text-5 my-4 text-center dual-text" data-text="Import a deck">
        Import a deck
      </h3>
      <UiTextInput
        v-model="code"
        placeholder="Paste a deck code"
        aria-label="Deck code"
        autocomplete="off"
        spellcheck="false"
      />

      <p v-if="error" class="error-message" role="alert">{{ error }}</p>
      <section v-else-if="preview?.factionId" class="preview">
        <div class="deck">
          <FactionIcon :faction-id="preview.factionId" :size="3" />
          <div>
            <p class="deck-name">{{ preview.name }}</p>
            <p>
              {{ FACTIONS[preview.factionId].name }} - {{ preview.size }} cards
            </p>
          </div>
        </div>
        <template v-if="preview.missing.length">
          <p>
            You don't own {{ sumBy(preview.missing, 'copies') }} of these cards.
            The deck will be imported without them:
          </p>
          <ul class="missing fancy-scrollbar">
            <li v-for="card in preview.missing" :key="card.blueprint.id">
              {{ card.copies }}x {{ card.blueprint.name }}
            </li>
          </ul>
        </template>
      </section>

      <footer class="flex justify-center mt-6 gap-6">
        <FancyButton
          type="button"
          text="Cancel"
          variant="error"
          @click="isOpened = false"
        />
        <FancyButton
          type="submit"
          text="Import"
          variant="info"
          :disabled="!canImport"
        />
      </footer>
    </form>
  </UiModal>
</template>

<style scoped lang="postcss">
h3 {
  font-family: 'Cinzel Decorative';
}

.error-message {
  margin-top: var(--size-3);
  color: var(--red-5);
  text-align: center;
}

.preview {
  display: grid;
  gap: var(--size-3);
  margin-top: var(--size-4);
}

.deck {
  display: flex;
  align-items: center;
  gap: var(--size-3);
}

.deck-name {
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
  overflow-wrap: anywhere;
}

.missing {
  max-height: 12rem;
  overflow-y: auto;
}
</style>
