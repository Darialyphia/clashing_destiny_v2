<script setup lang="ts">
import DeckCardListItem from './DeckCardListItem.vue';
import { useCollectionPage } from './useCollectionPage';

const { deckBuilder, deckEditorOptions } = useCollectionPage();

const cards = computed(() => {
  if (!deckEditorOptions.value.collapseFoil)
    return deckBuilder.value.mainDeckCards;

  const groupedCards: Record<string, typeof deckBuilder.value.mainDeckCards> =
    {};
  for (const card of deckBuilder.value.mainDeckCards) {
    const id = card.blueprint.id;
    if (!groupedCards[id]) groupedCards[id] = [];
    groupedCards[id].push(card);
  }

  const result: typeof deckBuilder.value.mainDeckCards = [];
  for (const group of Object.values(groupedCards)) {
    const nonFoil = group.find(card => !card.meta.isFoil);
    if (nonFoil) {
      result.push({
        ...nonFoil,
        copies: group.reduce((sum, card) => sum + card.copies, 0)
      });
    } else {
      const foilCard = group[0];
      result.push({ ...foilCard, meta: { ...foilCard.meta, isFoil: false } });
    }
  }

  return result;
});
</script>

<template>
  <div class="deck-cards">
    <TransitionGroup
      tag="ul"
      name="deck-row"
      class="overflow-y-auto fancy-scrollbar"
    >
      <li
        v-for="card in cards"
        :key="card.meta.cardId"
        class="deck-row"
        :data-deck-card-id="card.meta.cardId"
        :data-deck-blueprint-id="card.blueprintId"
      >
        <DeckCardListItem :card="card" />
      </li>
    </TransitionGroup>
  </div>
</template>

<style scoped lang="postcss">
.deck-cards {
  overflow-y: hidden;
  display: flex;
  flex-direction: column;
  display: grid;
  grid-template-rows: auto 1fr;
  > :deep(ul) {
    position: relative;
  }
}

.deck-row {
  width: 100%;
}

.deck-row-enter-active,
.deck-row-leave-active,
.deck-row-move {
  transition:
    transform 0.25s var(--ease-out-3),
    opacity 0.25s var(--ease-out-3);
}

.deck-row-enter-from,
.deck-row-leave-to {
  opacity: 0;
  transform: translateX(-3rem);
}

/* taken out of the flow so that the rows below slide up right away */
.deck-row-leave-active {
  position: absolute;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .deck-row-move {
    transition: none;
  }
  .deck-row-enter-from,
  .deck-row-leave-to {
    transform: none;
  }
}
</style>
