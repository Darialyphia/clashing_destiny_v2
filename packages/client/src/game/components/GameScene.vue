<script setup lang="ts">
import {
  useFxEvent,
  useGameClient,
  useGameState,
  useGameUi,
  useMyPlayer,
  useOpponentPlayer
} from '../composables/useGameClient';
import PlayedCard from './PlayedCard.vue';
import TriggeredSecret from './TriggeredSecret.vue';
import ChooseCardModal from './ChooseCardModal.vue';
import { useGameKeyboardControls } from '../composables/useGameKeyboardControls';
import { useGameLifecycle } from '../composables/useGameLifecycle';
import GameErrorModal from './GameErrorModal.vue';
import AnswerQuestionModal from './AnswerQuestionModal.vue';
import GameMenu from './GameMenu.vue';
import Camera from './Camera.vue';
import Hand from './Hand.vue';
import DraggedCard from './DraggedCard.vue';
import { useEventListener, usePageLeave } from '@vueuse/core';
import { INTERACTION_STATES } from '@game/engine/src/game/game.enums';
import CombatArrows from './CombatArrows.vue';
import AttackDeclarationFX from './AttackDeclarationFX.vue';
import TurnIndicator from './TurnIndicator.vue';
import RearrangeCardsModal from './RearrangeCardsModal.vue';
import InteractionCard from './InteractionCard.vue';
import GameBoard from './GameBoard.vue';
import OpponentHand from './OpponentHand.vue';
import ScoringArrow from './ScoringArrow.vue';
import InteractionArrows from './InteractionArrows.vue';
import type { PlayerClockState } from '../composables/useGameSocket';
import Deck from './Deck.vue';
import Debug from './Debug.vue';
import PlayerInfos from './PlayerInfos.vue';
import PileModal from './PileModal.vue';
import { useInspectedPile } from '../composables/useInspectedPile';
import BattleLog from './BattleLog.vue';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { useBodyClass } from '@/shared/composables/useBodyClass';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import HighlightedCard from './HighlightedCard.vue';
import { useGlobalGameSounds } from '../composables/useGlobalGameSounds';
import { GAME_FX_LAYER_ID } from './BoardCard/deathFx';

const homeRoute = useHomeRoute();

const { clocks, avatars = {} } = defineProps<{
  clocks?: Record<string, PlayerClockState>;
  // by player id, players without one get the default avatar
  avatars?: Record<string, string>;
  options: {
    teachingMode: boolean;
  };
}>();

useGlobalGameSounds();
useBodyClass('has-game-board');
const ui = useGameUi();
const { client } = useGameClient();
const state = useGameState();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();
// const board = useTemplateRef('board');
// useBoardResize(board);

useGameKeyboardControls();
// const myClock = computed(() => clocks?.[myPlayer.value.id]);
// const opponentClock = computed(() => clocks?.[opponentPlayer.value.id]);

const {
  inspectedPile,
  isOpened: isPileOpened,
  toggle: togglePile
} = useInspectedPile();

// looking at a pile must not cancel what the player was doing, like picking a target.
// Read on the way down, as the click that closes the pile has already closed it on the way up
let isInspectingPile = false;
useEventListener(
  'pointerdown',
  e => {
    isInspectingPile =
      isPileOpened.value ||
      (e.target instanceof Element && !!e.target.closest('.player-infos'));
  },
  { capture: true }
);

const isOutOfScreen = usePageLeave();

const resetUiState = async () => {
  if (!client.value.getActivePlayerIds().includes(myPlayer.value.id)) {
    return false;
  }

  await nextTick();
  const actionTaken = ui.value.reset();
  if (actionTaken) {
    client.value.optimisticStateManager.cancelPlayingCard();
  }
  return actionTaken;
};

watch(isOutOfScreen, out => {
  if (!out) return;
  resetUiState();
});

useEventListener('mouseup', e => {
  if (e.button !== 0) return; // only triggers on left click
  if (isInspectingPile) return;
  resetUiState();
});

useEventListener('contextmenu', async e => {
  if (isInspectingPile) return;
  const actionTaken = await resetUiState();
  if (actionTaken) {
    e.preventDefault();
  }
});

const isScreenDimmed = computed(() => {
  if (state.value.interaction.state !== INTERACTION_STATES.IDLE) return true;
  if (state.value.effectChain?.state === 'BUILDING') return true;
  return false;
});

// the pages of the UI revamp have a screen of their own for it
const isEndShownByPage = useGameLifecycle();
const winners = ref<string[]>([]);
useFxEvent(
  FX_EVENTS.GAME_OVER,
  event => {
    winners.value = event.winners;
  },
  { essential: true }
);
const hasWon = computed(() => winners.value.includes(myPlayer.value.id));
const isDraw = computed(() => winners.value.length > 1);
</script>

<template>
  <Debug />
  <div class="game-board-container">
    <PlayedCard />
    <TriggeredSecret />
    <ChooseCardModal />
    <CombatArrows />
    <AttackDeclarationFX />
    <ScoringArrow />
    <InteractionArrows />
    <AnswerQuestionModal />
    <RearrangeCardsModal />
    <Camera>
      <GameBoard :clocks="clocks">
        <template #battlefield>
          <slot name="battlefield" />
        </template>
      </GameBoard>
    </Camera>

    <div class="my-deck" :id="ui.DOMSelectors.mainDeck(myPlayer.id).id">
      <Deck
        :size="myPlayer.remainingCardsInMainDeck"
        :offset="{ x: -0.25, y: -0.5, z: 0.5 }"
      />
    </div>
    <div class="opponent-deck" :id="ui.DOMSelectors.mainDeck(opponent.id).id">
      <Deck
        :size="opponent.remainingCardsInMainDeck"
        :offset="{ x: -0.25, y: -0.5, z: 0.25 }"
      />
    </div>
  </div>

  <!-- particles that outlive the card they came from, like the embers of a destroyed one -->
  <div :id="GAME_FX_LAYER_ID" class="game-fx-layer" />

  <InteractionCard />

  <Transition>
    <div class="vignette" v-if="isScreenDimmed" />
  </Transition>

  <div class="my-hand">
    <Hand :player-id="myPlayer.id" :key="myPlayer.id" />
  </div>

  <div class="opponent-hand">
    <OpponentHand
      :is-revealed="options.teachingMode"
      :player-id="opponent.id"
    />
  </div>

  <div
    class="battle-log-container"
    :class="{ 'above-player': ui.displayedElements.playerInfos }"
  >
    <BattleLog />
  </div>
  <template v-if="ui.displayedElements.playerInfos">
    <PlayerInfos
      class="opponent-player"
      :player="opponent"
      :avatar="avatars[opponent.id]"
      @inspect-pile="togglePile(opponent.id, $event)"
    />
    <PlayerInfos
      class="my-player"
      :player="myPlayer"
      :avatar="avatars[myPlayer.id]"
      @inspect-pile="togglePile(myPlayer.id, $event)"
    />
  </template>
  <PileModal
    v-if="inspectedPile"
    v-model="isPileOpened"
    :player-id="inspectedPile.playerId"
    :pile="inspectedPile.pile"
  />

  <DraggedCard />
  <div v-if="winners.length && !isEndShownByPage" class="game-over">
    <slot name="game-over" :has-won="hasWon" :is-draw="isDraw">
      <p v-if="hasWon">You have won the game!</p>
      <p v-else>You have lost the game.</p>
      <FancyButton text="Back to Home" :to="homeRoute" />
    </slot>
  </div>
  <GameMenu>
    <template #menu>
      <slot name="menu" />
    </template>
  </GameMenu>
  <TurnIndicator />
  <HighlightedCard />

  <slot name="board-additional" />

  <GameErrorModal />
</template>

<style scoped lang="postcss">
:global(body.has-game-board) {
  overflow: hidden;
}

.game-board-container {
  width: 100vw;
  height: 100dvh;
  background-size: cover;
  overflow: hidden;
  position: relative;
  transform-style: preserve-3d;
  perspective: 1500px;
  background: black;
}

.game-fx-layer {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 2;
}

.my-hand {
  position: fixed;
  width: 100%;
  bottom: 185px;
  left: 0;

  @screen lt-lg {
    bottom: 90px;
  }
}

.opponent-hand {
  position: fixed;
  width: 100%;
  top: 0%;
  left: 0;
  @media (max-height: 920px) {
    top: -5%;
  }
  @screen lt-lg {
    top: -35%;
  }
}

.vignette {
  position: fixed;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    ellipse at center,
    rgba(0, 0, 0, 0) 45%,
    rgba(0, 0, 0, 0.5) 90%
  );
  z-index: 1;

  &.v-enter-active,
  &.v-leave-active {
    transition: opacity 0.6s ease;
  }

  &.v-enter-from,
  &.v-leave-to {
    opacity: 0;
  }
}

.my-deck {
  --pixel-scale: 1;
  perspective: 1500px;
  perspective-origin: -2000px 2000px;
  position: absolute;
  right: var(--size-11);
  bottom: 30px;
  transform-style: preserve-3d;

  @screen lt-lg {
    scale: 0.5;
    right: -40px;
    bottom: -100px;
  }

  > * > * {
    border-bottom: #73473a 1px solid;
    border-left: #af7d48 1px solid;
  }
}
.opponent-deck {
  --pixel-scale: 1;
  perspective: 1500px;
  perspective-origin: 3000px 2000px;
  position: absolute;
  right: var(--size-10);
  top: 30px;
  transform-style: preserve-3d;

  @screen lt-lg {
    scale: 0.5;
    right: -40px;
    top: -100px;
  }

  > * > * {
    border-right: #73473a 1px solid;
    border-bottom: #af7d48 1px solid;
  }
}

.battle-log-container {
  position: absolute;
  left: var(--size-2);
  bottom: calc(var(--size-5) + var(--battle-log-offset, 0px));

  &.above-player {
    --battle-log-offset: 90px;
    @media (max-width: 1600px), (max-height: 920px) {
      --battle-log-offset: 60px;
    }
  }
}

.opponent-player,
.my-player {
  position: fixed;
  left: var(--size-2);
}
.opponent-player {
  top: var(--size-2);
}
.my-player {
  bottom: var(--size-2);
}

.game-over {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-6);
  z-index: 20;
  p {
    color: white;
  }
}
</style>
