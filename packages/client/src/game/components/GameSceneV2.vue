<script setup lang="ts">
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { useBodyClass } from '@/shared/composables/useBodyClass';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import BattleStage from '../battle/BattleStage.vue';
import LiveBattle from '../battle/live/LiveBattle.vue';
import { getBoardLook } from '../battle/looks';
import { useBattleLog } from '../composables/useBattleLog';
import {
  useFxEvent,
  useMyPlayer,
  useOpponentPlayer
} from '../composables/useGameClient';
import { useGameKeyboardControls } from '../composables/useGameKeyboardControls';
import { useGameLifecycle } from '../composables/useGameLifecycle';
import type { PlayerClockState } from '../composables/useGameSocket';
import GameErrorModal from './GameErrorModal.vue';
import GameMenu from './GameMenu.vue';

/**
 * The redesigned game screen, made for phones as much as for desktops. It takes the place of GameScene, with the same
 * props and slots, for the players who have turned it on.
 */
const { clocks, avatars, options, isSingle, refusals } = defineProps<{
  clocks?: Record<string, PlayerClockState>;
  /** by player id, players without one get the default avatar */
  avatars?: Record<string, string>;
  options: { teachingMode: boolean };
  /** on the left battlefield only */
  isSingle?: boolean;
  /** how many times the player was stopped from doing something that the rules allow, by the tutorial */
  refusals?: number;
}>();
defineSlots<{
  menu?: () => any;
  'game-over'?: (props: { hasWon: boolean; isDraw: boolean }) => any;
  'board-additional'?: () => any;
  /** instead of the button that ends the player's action, for someone who only watches */
  turn?: () => any;
  /** on the stage, over the game */
  over?: () => any;
}>();

useBodyClass('has-game-board');
useBodyClass('has-client-v2');
useGameKeyboardControls();
const homeRoute = useHomeRoute();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();
const skins = computed(() => ({
  mine: getBoardLook(myPlayer.value.boardSkinId, 'mine'),
  theirs: getBoardLook(opponent.value.boardSkinId, 'theirs')
}));
const menu = useTemplateRef('menu');
const { entries: log } = useBattleLog();

// the pages of the new UI have a screen of their own for it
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
  <div class="client-v2 scene">
    <BattleStage>
      <!-- the sandbox changes sides: what was going on for one of them is over -->
      <LiveBattle
        :key="myPlayer.id"
        :clocks="clocks"
        :avatars="avatars"
        :is-their-hand-shown="options.teachingMode"
        :is-single="isSingle"
        :refusals="refusals"
        :skins="skins"
        :log="log"
        @menu="menu?.open()"
      >
        <template v-if="$slots.turn" #turn><slot name="turn" /></template>
        <template #over><slot name="over" /></template>
      </LiveBattle>
    </BattleStage>
  </div>

  <div v-if="winners.length && !isEndShownByPage" class="game-over">
    <slot name="game-over" :has-won="hasWon" :is-draw="isDraw">
      <p v-if="hasWon">You have won the game!</p>
      <p v-else>You have lost the game.</p>
      <FancyButton text="Back to Home" :to="homeRoute" />
    </slot>
  </div>
  <GameMenu ref="menu" :has-button="false">
    <template #menu>
      <slot name="menu" />
    </template>
  </GameMenu>
  <slot name="board-additional" />
  <GameErrorModal />
</template>

<style scoped lang="postcss">
.scene {
  position: fixed;
  inset: 0;
  isolation: isolate;
  overflow: clip;
}
.game-over {
  position: fixed;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 1rem;
  background: #000000c0;
  font-size: 2rem;
  text-align: center;
}
</style>
