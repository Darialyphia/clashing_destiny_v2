<script setup lang="ts">
import { useResponsive } from '@/shared/composables/useResponsive';
import { useCollectionPage } from './useCollectionPage';
import { useDeckCardDrag, type DeckCard } from './useDeckCardDrag';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { CardId } from '@game/api';
import { useDoubleTap } from '@/shared/composables/useDoubleTap';

const { card } = defineProps<{
  card: {
    card: CardBlueprint;
    id: string;
    isFoil: boolean;
    copiesOwned: number;
  };
}>();

const {
  deckBuilder,
  isEditingDeck,
  selectCard,
  selectedCard,
  playCardAddDeniedSound,
  deckFactionId,
  getFoilEffectId
} = useCollectionPage();

const canAddCard = computed(() => {
  if (!isEditingDeck.value) return false;
  if (card.copiesOwned === 0) return false;

  const existing = deckBuilder.value.getCardById(card.id);
  if (existing && card.copiesOwned <= existing.copies) {
    return false;
  }

  return deckBuilder.value.canAdd(
    existing ?? {
      blueprintId: card.card.id,
      copies: 0,
      meta: {
        cardId: card.id as CardId,
        isFoil: card.isFoil
      }
    }
  );
});

const root = useTemplateRef('root');

const { dragged, onPointerdown, addFromElement } = useDeckCardDrag();
const deckCard = computed<DeckCard>(() => ({
  blueprint: card.card,
  cardId: card.id as CardId,
  isFoil: card.isFoil
}));
const isDragged = computed(
  () =>
    dragged.value?.source === 'collection' &&
    dragged.value.card.cardId === card.id
);

const onClick = () => {
  if (!isEditingDeck.value) return;
  if (!canAddCard.value) {
    playCardAddDeniedSound();
    return;
  }

  addFromElement(deckCard.value, root.value);
};

const isInvisible = ref(false);
watch(selectedCard, () => {
  // we add a delay to avoid flickering when right clicking a card to see the modal
  // because the modal has some Flip shenanigans going on
  if (selectedCard.value?.id === card.id) {
    setTimeout(() => {
      isInvisible.value = true;
    }, 0);
  } else {
    isInvisible.value = false;
  }
});

const { isTouchDevice } = useResponsive();
const onRightClick = () => {
  if (isTouchDevice || dragged.value) return;
  selectCard(card.id);
};

useDoubleTap(root, () => {
  selectCard(card.id);
});
</script>

<template>
  <div ref="root" class="relative">
    <BlueprintCard
      :blueprint="card.card"
      :deck-faction-id="isEditingDeck ? deckFactionId : null"
      show-stats
      :is-foil="card.isFoil"
      :foil-effect-id="getFoilEffectId(card.id)"
      class="collection-card"
      :class="{
        disabled: card.copiesOwned === 0 || (isEditingDeck && !canAddCard),
        invisible: isInvisible,
        editing: isEditingDeck,
        dragged: isDragged
      }"
      :data-flip-id="`collection-card-${card.id}`"
      @click="onClick"
      @pointerdown="
        onPointerdown($event, {
          card: deckCard,
          source: 'collection',
          element: root,
          canDrag: canAddCard
        })
      "
      @dragstart.prevent
      @contextmenu.prevent="onRightClick"
    />

    <div class="copies-owned">X{{ card.copiesOwned }}</div>
  </div>
</template>

<style scoped lang="postcss">
.collection-card {
  --transition-duration: 0.7s;

  /* &:is(.v-enter-active, .v-leave-active) {
    transition: all var(--transition-duration) var(--ease-spring-3);
  }

  &:is(.v-enter-from, .v-leave-to) {
    transform: translateY(15px);
    opacity: 0.5;
  } */

  &.invisible {
    opacity: 0;
    pointer-events: none;
  }

  /* on touch devices, swiping vertically scrolls the list and swiping sideways drags the card */
  &.editing {
    touch-action: pan-y;
  }

  &.dragged {
    opacity: 0.4;
  }
}

.collection-card.disabled {
  filter: grayscale(50%) brightness(60%);
  opacity: 0.75;
}

.collection-card:not(.disabled):hover {
  cursor: url('@/assets/ui/cursor-hover.png'), auto;
}
.copies-owned {
  position: absolute;
  bottom: calc(var(--pixel-scale) * -10px);
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
  font-size: var(--font-size-0);
  user-select: none;
  -webkit-text-stroke: 3px black;
  paint-order: stroke fill;
  display: grid;
  place-items: center;
  margin-top: var(--size-1);
  background: #222;
  padding: 0 var(--size-1);
}
</style>
