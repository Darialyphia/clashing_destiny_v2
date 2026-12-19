<script setup lang="ts">
import type { UserDeck } from '@/card/composables/useDecks';
import ReplayGame from '@/replay/components/ReplayGame.vue';
import { useAIMatch } from '@/replay/composables/useAIMatch';
import BackButton from '@/shared/components/BackButton.vue';
import PageTitle from '@/shared/components/PageTitle.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import UiButton from '@/ui/components/UiButton.vue';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import type { PlayerOptions } from '@game/engine/src/player/player.entity';
import { getDeckCardFoilEffectId } from '@game/engine/src/card/foil-effects';
import DeckSelector from '../sandbox/DeckSelector.vue';

definePage({
  name: 'WatchAI',
  path: '/client/watch-ai',
  meta: {
    wrapperClass: 'page-blur'
  }
});

// the matches saved by the engine's llm-match script are a development tool
const canOpenSavedMatch = import.meta.env.DEV;

const p1Deck = ref<UserDeck | null>(null);
const p2Deck = ref<UserDeck | null>(null);

const { state, start, reset } = useAIMatch();

const getPlayerOptions = (
  id: string,
  name: string,
  deck: UserDeck
): PlayerOptions => ({
  id,
  name,
  deck: {
    cards: deck.cards.flatMap(card =>
      Array.from({ length: card.copies }, () => ({
        blueprintId: card.blueprintId,
        isFoil: card.isFoil,
        foilEffectId: getDeckCardFoilEffectId(deck, card)
      }))
    ),
    factionId: deck.factionId,
    cardSkinId: deck.cardSkinId
  }
});

const play = () => {
  if (!p1Deck.value || !p2Deck.value) return;
  const players = [
    getPlayerOptions('p1', `AI 1 (${p1Deck.value.name})`, p1Deck.value),
    getPlayerOptions('p2', `AI 2 (${p2Deck.value.name})`, p2Deck.value)
  ];
  // the first player takes the first turn
  if (Math.random() < 0.5) players.reverse();

  start({
    type: 'play',
    options: {
      // a worker can't be sent reactive objects
      players: JSON.parse(JSON.stringify(players)),
      rngSeed: `watch-ai-${Math.random().toString(36).substring(2, 15)}`
    }
  });
};

const fileInput = useTemplateRef<HTMLInputElement>('fileInput');
const openSavedMatch = async () => {
  const file = fileInput.value?.files?.[0];
  if (!file) return;
  const content = await file.text();
  // so that the same file can be chosen again
  if (fileInput.value) fileInput.value.value = '';
  start({ type: 'open', file: content });
};
</script>

<template>
  <ReplayGame v-if="state.status === 'ready'" :replay="state.replay">
    <template #actions>
      <FancyButton text="New game" class="w-full" @click="reset" />
    </template>
  </ReplayGame>

  <div v-else class="page">
    <BackButton
      class="absolute top-10 left-8 lt-lg:top-3 lt-lg:left-0 z-1"
      :to="{ name: 'SelectMode' }"
    />

    <template v-if="state.status === 'idle'">
      <PageTitle title="Select Decks" />

      <DeckSelector
        v-model:p1Deck="p1Deck"
        v-model:p2Deck="p2Deck"
        :labels="['AI 1', 'AI 2']"
        @start="play"
      >
        <div v-if="canOpenSavedMatch" class="saved-match">
          <UiButton @click="fileInput?.click()">Open a saved match</UiButton>
          <input
            ref="fileInput"
            type="file"
            accept=".json"
            hidden
            @change="openSavedMatch"
          />
        </div>
      </DeckSelector>
    </template>

    <section v-else class="status surface" aria-live="polite">
      <template v-if="state.status === 'playing'">
        <UiSpinner size="8" />
        <p>The AIs are playing their game...</p>
        <p class="turn">
          {{ state.turn ? `Turn ${state.turn}` : 'Getting ready' }}
        </p>
        <FancyButton text="Cancel" @click="reset" />
      </template>
      <template v-else>
        <h2>The game could not be played</h2>
        <p>{{ state.message }}</p>
        <FancyButton text="Back" @click="reset" />
      </template>
    </section>
  </div>
</template>

<style lang="postcss" scoped>
.page {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  padding-top: var(--size-8);
  background-image: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
  @screen lt-lg {
    padding-top: var(--size-3);
    padding-inline: var(--size-9);
    overflow-y: auto;
  }
}

.saved-match {
  display: flex;
  justify-content: center;
  margin-top: var(--size-6);
}

.status {
  margin: auto;
  max-width: var(--size-content-3);
  padding: var(--size-7) var(--size-8);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-4);
  text-align: center;
  font-size: var(--font-size-3);
}

.turn {
  color: var(--text-2);
}
</style>
