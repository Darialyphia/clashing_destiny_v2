<script setup lang="ts">
import AIGame from '@/game/components/AIGame.vue';
import BackButton from '@/shared/components/BackButton.vue';
import PageTitle from '@/shared/components/PageTitle.vue';
import Sound from '@/shared/components/Sound.vue';
import { type UserDeck } from '@/card/composables/useDecks';
import { useMe } from '@/auth/composables/useMe';
import type { AIGameOptions } from '@/game/composables/useAIGame';
import DeckSelector from '../sandbox/DeckSelector.vue';
import type { PlayerOptions } from '@game/engine/src/player/player.entity';
import { getDeckCardFoilEffectId } from '@game/engine/src/card/foil-effects';

definePage({
  name: 'Singleplayer',
  path: '/client/singleplayer',
  meta: {
    wrapperClass: 'page-blur'
  }
});

const PLAYER_ID = 'player';
const AI_PLAYER_ID = 'ai';

type TurnOrder = 'first' | 'second' | 'random';
const TURN_ORDERS: Array<{ id: TurnOrder; label: string }> = [
  { id: 'first', label: 'Go First' },
  { id: 'second', label: 'Go Second' },
  { id: 'random', label: 'Random' }
];

const { data: me } = useMe();

const playerDeck = ref<UserDeck | null>(null);
const aiDeck = ref<UserDeck | null>(null);
const turnOrder = ref<TurnOrder>('random');
// set when the game starts, so a random turn order is drawn again for every game
const gameOptions = ref<AIGameOptions | null>(null);

const getCards = (deck: UserDeck) =>
  deck.cards.flatMap(card =>
    Array.from({ length: card.copies }, () => ({
      blueprintId: card.blueprintId,
      isFoil: card.isFoil,
      foilEffectId: getDeckCardFoilEffectId(deck, card)
    }))
  );

const getPlayerOptions = (
  id: string,
  name: string,
  deck: UserDeck
): PlayerOptions => ({
  id,
  name,
  deck: {
    cards: getCards(deck),
    factionId: deck.factionId,
    cardSkinId: deck.cardSkinId
  }
});

const start = () => {
  if (!playerDeck.value || !aiDeck.value) return;

  const player = getPlayerOptions(
    PLAYER_ID,
    me.value?.username ?? 'Player',
    playerDeck.value
  );
  const ai = getPlayerOptions(AI_PLAYER_ID, 'AI', aiDeck.value);
  const goesFirst =
    turnOrder.value === 'random'
      ? Math.random() < 0.5
      : turnOrder.value === 'first';

  gameOptions.value = {
    // the first player takes the first turn
    players: goesFirst ? [player, ai] : [ai, player],
    rngSeed: `singleplayer-${Math.random().toString(36).substring(2, 15)}`,
    playerId: PLAYER_ID,
    aiPlayerId: AI_PLAYER_ID
  };
};
</script>

<template>
  <div v-if="!gameOptions" class="page">
    <BackButton
      class="absolute top-10 left-8 lt-lg:top-3 lt-lg:left-0 z-1"
      :to="{ name: 'SelectMode' }"
    />

    <PageTitle title="Select Decks" />

    <DeckSelector
      v-model:p1Deck="playerDeck"
      v-model:p2Deck="aiDeck"
      :labels="['You', 'AI']"
      @start="start"
    >
      <fieldset class="turn-order">
        <legend>Turn Order</legend>
        <Sound
          v-for="option in TURN_ORDERS"
          :key="option.id"
          sound="select"
          :triggers="['mouseup']"
        >
          <label :class="{ active: turnOrder === option.id }">
            <input
              v-model="turnOrder"
              type="radio"
              name="turn-order"
              :value="option.id"
            />
            {{ option.label }}
          </label>
        </Sound>
      </fieldset>
    </DeckSelector>
  </div>
  <AIGame v-else :options="gameOptions" @play-again="gameOptions = null" />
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

.turn-order {
  border: none;
  padding: 0;
  display: flex;
  justify-content: center;
  gap: var(--size-3);
  margin-top: var(--size-8);

  legend {
    width: 100%;
    margin-bottom: var(--size-3);
    text-align: center;
    font-weight: var(--font-weight-6);
    color: var(--text-1);
  }

  label {
    cursor: url('@/assets/ui/cursor-hover.png'), auto;
    min-width: var(--size-12);
    padding: var(--size-2) var(--size-4);
    border: solid var(--border-size-2) transparent;
    border-radius: var(--radius-2);
    text-align: center;
    font-weight: var(--font-weight-5);
    background-color: hsl(var(--color-surface-4-hsl) / 0.4);
    transition: all 0.15s var(--ease-1);

    &:hover {
      background-color: hsl(var(--color-surface-4-hsl) / 0.8);
    }

    &.active {
      background-color: hsl(var(--color-primary-hsl) / 0.15);
      border-color: var(--primary);
      box-shadow: 0 0 12px hsl(var(--color-primary-hsl) / 0.35);
    }

    &:has(input:focus-visible) {
      outline: solid var(--border-size-2) var(--primary);
      outline-offset: 2px;
    }
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
}
</style>
