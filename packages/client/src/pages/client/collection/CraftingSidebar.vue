<script setup lang="ts">
import { api } from '@game/api';
import {
  DECRAFTING_REWARD_PER_RARITY,
  FOIL_DECRAFTING_REWARD_MULTIPLIER
} from '@game/api/src/convex/card/card.constants';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { MAX_DECK_COPIES_PER_KIND } from '@game/engine/src/card/validators/standard.validator';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { useAuthedMutation, useAuthedQuery } from '@/auth/composables/useAuth';
import { useMe } from '@/auth/composables/useMe';
import CraftingShardIcon from '@/player/components/CraftingShardIcon.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import UiModal from '@/ui/components/UiModal.vue';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import { useToast } from '@/ui/composables/useToast';
import CraftingCardPanel from './CraftingCardPanel.vue';
import { useCollectionPage } from './useCollectionPage';

const { selectedCard } = useCollectionPage();
const { data: me } = useMe();
const { add: addToast } = useToast();

// the whole collection, whatever the filters of the page
const { data: collection } = useAuthedQuery(api.cards.myCollection, {});

// foil and regular copies are counted apart, like the server does
const extras = computed(() => {
  let copies = 0;
  let shards = 0;
  for (const card of collection.value ?? []) {
    const blueprint = CARDS_DICTIONARY[card.blueprintId];
    if (!blueprint) continue;
    const extraCopies =
      card.copiesOwned - MAX_DECK_COPIES_PER_KIND[blueprint.kind];
    if (extraCopies <= 0) continue;

    const multiplier = card.isFoil ? FOIL_DECRAFTING_REWARD_MULTIPLIER : 1;
    copies += extraCopies;
    shards +=
      DECRAFTING_REWARD_PER_RARITY[blueprint.rarity] * multiplier * extraCopies;
  }
  return { copies, shards };
});

const isConfirmOpened = ref(false);
const { mutate: decraftExtras, isLoading: isDecraftingExtras } =
  useAuthedMutation(api.cards.decraftExtraCards, {
    onSuccess: data => {
      isConfirmOpened.value = false;
      addToast({
        title: 'Extra copies disenchanted',
        description: `${data.totalCardsDecrafted} cards were disenchanted for ${data.totalCraftingShardsGained} shards.`,
        variant: 'success'
      });
    },
    onError: error => {
      addToast({
        title: 'Error disenchanting extra copies',
        description: error.message,
        variant: 'error'
      });
    }
  });
</script>

<template>
  <div class="crafting-sidebar">
    <header class="balance">
      <CraftingShardIcon />
      {{ me?.wallet.craftingShards ?? 0 }}
    </header>

    <div class="selected-card fancy-scrollbar">
      <CraftingCardPanel
        v-if="selectedCard"
        :key="selectedCard.id"
        :card="selectedCard"
      />
      <p v-else class="hint">Select a card to craft or disenchant it.</p>
    </div>

    <footer>
      <FancyButton
        class="w-full"
        text="Disenchant all extras"
        variant="error"
        size="sm"
        :disabled="extras.copies === 0"
        @click="isConfirmOpened = true"
      />
      <p class="extras-summary">
        <template v-if="extras.copies">
          {{ extras.copies }} extra copies, +{{ extras.shards }} shards
        </template>
        <template v-else>No extra copies</template>
      </p>
    </footer>

    <UiModal
      v-model:is-opened="isConfirmOpened"
      title="Disenchant all extra copies"
      description="Disenchant every copy beyond the ones a deck can use"
      :style="{ '--ui-modal-size': 'var(--size-sm)' }"
    >
      <div class="confirm surface">
        <h2>Disenchant all extra copies?</h2>
        <p>
          You keep {{ MAX_DECK_COPIES_PER_KIND[CARD_KINDS.MINION] }} copies of
          every card ({{ MAX_DECK_COPIES_PER_KIND[CARD_KINDS.LOCATION] }} of
          every location), and as many of its foil version.
          {{ extras.copies }} copies will be disenchanted for
          {{ extras.shards }} shards.
        </p>
        <footer class="confirm-actions">
          <FancyButton
            text="Cancel"
            size="sm"
            :disabled="isDecraftingExtras"
            @click="isConfirmOpened = false"
          />
          <FancyButton
            text="Disenchant"
            variant="error"
            size="sm"
            :disabled="isDecraftingExtras"
            @click="decraftExtras({})"
          >
            <template v-if="isDecraftingExtras" #right>
              <UiSpinner size="5" />
            </template>
          </FancyButton>
        </footer>
      </div>
    </UiModal>
  </div>
</template>

<style scoped lang="postcss">
.crafting-sidebar {
  height: 100%;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: var(--size-4);
  overflow: hidden;
}

.balance {
  --pixel-scale: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--size-2);
  font-size: var(--font-size-4);
  font-weight: var(--font-weight-7);
}

.selected-card {
  overflow-y: auto;
  overflow-x: hidden;
}

.hint {
  margin-top: var(--size-8);
  text-align: center;
  color: var(--text-2);
}

footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-1);
}

.extras-summary {
  font-size: var(--font-size-0);
  color: var(--text-2);
}

.confirm {
  padding: var(--size-6);
  display: flex;
  flex-direction: column;
  gap: var(--size-4);

  h2 {
    font-size: var(--font-size-4);
  }
}

.confirm-actions {
  flex-direction: row;
  justify-content: flex-end;
  gap: var(--size-3);
}
</style>
