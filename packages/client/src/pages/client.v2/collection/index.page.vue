<script setup lang="ts">
import { whenever } from '@vueuse/core';
import type { DeckId } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import {
  BOARD_SKINS,
  type BoardSkinId
} from '@game/engine/src/board/board-skins';
import { CARD_SKINS, type CardSkinId } from '@game/engine/src/card/card-skins';
import {
  FOIL_EFFECTS,
  type FoilEffectId
} from '@game/engine/src/card/foil-effects';
import { useStage } from '@/client-v2/composables/useStage';
import CardBrowser from './CardBrowser.vue';
import CardInspector from './CardInspector.vue';
import DeckEditor from './DeckEditor.vue';
import DeckList from './DeckList.vue';
import DeckLook from './DeckLook.vue';
import { useCardFilters } from './useCardFilters';
import { provideCollection } from './useCollection';

definePage({
  name: 'ClientV2Collection',
  meta: {
    requiresAuth: true
  }
});

const { playSound } = useStage();
const {
  builder,
  areDecksLoading,
  isEditing,
  openedDeck,
  look,
  openLook,
  closeLook,
  stopEditing
} = provideCollection();

const filters = useCardFilters();
// once the deck is there: its faction is what the cards are filtered by
watch(
  [isEditing, () => openedDeck.value?.id],
  ([isEditing, deckId]) => {
    if (!isEditing) filters.startForDeck(null, null);
    else if (deckId) filters.startForDeck(deckId, builder.value.factionId);
  },
  { immediate: true }
);
// from the news of the home page
const route = useRoute();
if (route.query.show === 'new') filters.showNew();
// from the shop: what was bought there goes on the deck, and shows up on it
const router = useRouter();
const {
  look: dressedId,
  skin,
  board,
  foil
} = route.query as Record<string, string>;
if (dressedId) {
  openLook(
    dressedId as DeckId,
    null,
    (skin && 'skin') || (board && 'board') || 'foil'
  );
  whenever(
    () => openedDeck.value?.id === dressedId,
    () => {
      if (skin in CARD_SKINS) builder.value.setCardSkin(skin as CardSkinId);
      if (board in BOARD_SKINS) {
        builder.value.setBoardSkin(board as BoardSkinId);
      }
      if (foil in FOIL_EFFECTS) {
        builder.value.setFoilEffect(foil as FoilEffectId);
      }
    },
    { once: true, immediate: true }
  );
  // it is only done once, not each time the page is loaded
  onMounted(() => router.replace({ query: {} }));
}

const inspected = shallowRef<{ card: CardBlueprint; isFoil: boolean } | null>(
  null
);
const inspect = (card: CardBlueprint, isFoil: boolean) => {
  inspected.value = { card, isFoil };
  playSound('whoosh');
};
</script>

<template>
  <main class="collection" :class="{ 'is-customizing': look }">
    <h1 class="sr-only">Collection</h1>
    <CardBrowser :filters="filters" @inspect="inspect" />

    <aside data-in="right">
      <DeckList v-if="!isEditing" />
      <DeckEditor
        v-else-if="openedDeck"
        :key="openedDeck.id"
        @show-locations="filters.showLocations()"
        @inspect="inspect"
      />
      <p v-else class="no-deck">
        <template v-if="areDecksLoading">Loading your deck…</template>
        <template v-else>
          This deck doesn’t exist anymore.
          <button class="link" @click="stopEditing">See your decks</button>
        </template>
      </p>
    </aside>

    <Transition name="overlay">
      <CardInspector
        v-if="inspected"
        :key="inspected.card.id"
        :card="inspected.card"
        :is-foil="inspected.isFoil"
        @close="inspected = null"
      />
    </Transition>
    <Transition name="overlay">
      <DeckLook
        v-if="look && openedDeck?.id === look.deckId"
        :card-id="look.cardId"
        :opened-tab="look.tab"
        @close="closeLook"
      />
    </Transition>
  </main>
</template>

<style scoped lang="postcss">
.collection {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 27rem;
  grid-template-rows: minmax(0, 1fr);
  column-gap: 2.5rem;
  padding: 7rem 3rem 0;
  /* the look of a deck covers the Play button */
  &.is-customizing {
    z-index: 25;
  }
}
/* phones: the filters are a tab on the edge */
.is-compact .collection {
  padding-top: 6rem;
  padding-left: 5.5rem;
}
.is-compact aside {
  padding-top: 1rem;
}
.no-deck {
  padding-top: 4rem;
  font-size: 1.2rem;
  text-align: center;
  color: var(--soft);
}

.overlay-enter-active,
.overlay-leave-active {
  transition: opacity 0.2s;
}
.overlay-enter-from,
.overlay-leave-to {
  opacity: 0;
}
</style>
