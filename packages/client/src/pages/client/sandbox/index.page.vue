<script setup lang="ts">
import Sandbox from '@/game/components/Sandbox.vue';
import BackButton from '@/shared/components/BackButton.vue';
import PageTitle from '@/shared/components/PageTitle.vue';
import { type UserDeck } from '@/card/composables/useDecks';
import DeckSelector from './DeckSelector.vue';
import type { PlayerOptions } from '@game/engine/src/player/player.entity';
import { getDeckCardFoilEffectId } from '@game/engine/src/card/foil-effects';

definePage({
  name: 'Sandbox',
  path: '/client/sandbox',
  meta: {
    wrapperClass: 'page-blur'
  }
});

const p1Deck = ref<UserDeck | null>(null);
const p2Deck = ref<UserDeck | null>(null);
const isStarted = ref(false);

const getCards = (deck: UserDeck) =>
  deck.cards.flatMap(card =>
    Array.from({ length: card.copies }, () => ({
      blueprintId: card.blueprintId,
      isFoil: card.isFoil,
      foilEffectId: getDeckCardFoilEffectId(deck, card)
    }))
  );

const playersConfig = computed(() => {
  if (!p1Deck.value || !p2Deck.value) return null;
  return [
    {
      id: 'p1',
      name: 'Player 1',
      deck: {
        cards: getCards(p1Deck.value),
        factionId: p1Deck.value.factionId,
        cardSkinId: p1Deck.value.cardSkinId
      }
    },
    {
      id: 'p2',
      name: 'Player 2',
      deck: {
        cards: getCards(p2Deck.value),
        factionId: p2Deck.value.factionId,
        cardSkinId: p2Deck.value.cardSkinId
      }
    }
  ] as [PlayerOptions, PlayerOptions];
});
</script>

<template>
  <div v-if="!isStarted" class="page">
    <BackButton
      class="absolute top-10 left-8 lt-lg:top-3 lt-lg:left-0 z-1"
      :to="{ name: 'SelectMode' }"
    />

    <PageTitle title="Select Decks" />

    <DeckSelector
      v-model:p1Deck="p1Deck"
      v-model:p2Deck="p2Deck"
      @start="isStarted = true"
    />
  </div>
  <Sandbox v-else-if="playersConfig" :players="playersConfig" />
</template>

<style lang="postcss" scoped>
.page {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  padding-top: var(--size-7);
  background-image: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
  @screen lt-lg {
    padding-top: var(--size-3);
    padding-inline: var(--size-9);
    overflow-y: auto;
  }
}
</style>
