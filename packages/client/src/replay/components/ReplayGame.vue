<script setup lang="ts">
import { until } from '@vueuse/core';
import { ReplayPlayer } from '@game/engine/src/client/replay-player';
import type { GameReplay } from '@game/engine/src/game/replay';
import { provideGameClient } from '@/game/composables/useGameClient';
import { useFxAdapter } from '@/game/composables/useFxAdapter';
import { useIsGameCovered } from '@/game/composables/useGameCover';
import GameScene from '@/game/components/GameScene.vue';
import GameSceneV2 from '@/game/components/GameSceneV2.vue';
import GameSettingsButton from '@/game/components/GameSettingsButton.vue';
import DoubleBattlefield from '@/game/components/MinionZone/DoubleBattlefield.vue';
import { useReplayPlayer } from '../composables/useReplayPlayer';
import ReplayControls from './ReplayControls.vue';
import ReplayPad from './ReplayPad.vue';
import ReplayGameOver from './ReplayGameOver.vue';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';

const homeRoute = useHomeRoute();

const { replay, isNewScreen = false } = defineProps<{
  replay: GameReplay;
  /** the redesigned one, see GameSceneV2 */
  isNewScreen?: boolean;
}>();

defineSlots<{
  // more buttons, shown in the menu and when the game is over
  actions?: () => any;
}>();

const player = new ReplayPlayer(replay);

const { client, playerId } = provideGameClient({
  networkAdapter: player.networkAdapter,
  fxAdapter: useFxAdapter(),
  gameType: 'online',
  playerId: replay.initialState.players[0].id,
  isSpectator: true
});

const playback = useReplayPlayer(player);

// the board follows the client's player: changing it shows the game from the other side
const watchedPlayerName = computed(
  () =>
    replay.initialState.players.find(p => p.id === playerId.value)?.name ?? ''
);
const switchSide = () => {
  const other = replay.initialState.players.find(p => p.id !== playerId.value);
  if (other) playerId.value = other.id;
};

const sceneKey = ref(0);
const rewind = async () => {
  await player.rewind();
  sceneKey.value++;
};
const watchAgain = async () => {
  await rewind();
  player.play();
};

const isCovered = useIsGameCovered();
onMounted(async () => {
  await player.initialize(client.value);
  // the fx of the first snapshots need the board to be rendered
  await nextTick();
  await until(isCovered).toBe(false);
  player.play();
});
</script>

<template>
  <component
    :is="isNewScreen ? GameSceneV2 : GameScene"
    v-if="client.isReady"
    :key="sceneKey"
    :options="{ teachingMode: true }"
  >
    <template #menu>
      <GameSettingsButton />
      <slot name="actions" />
      <FancyButton :to="homeRoute" text="Quit" class="w-full" variant="error" />
    </template>

    <template #battlefield>
      <DoubleBattlefield />
    </template>

    <template #game-over="{ hasWon, isDraw }">
      <ReplayGameOver
        :has-won="hasWon"
        :is-draw="isDraw"
        :is-new-screen="isNewScreen"
        @watch-again="watchAgain"
      >
        <slot name="actions" />
      </ReplayGameOver>
    </template>

    <template #turn>
      <ReplayPad
        :cursor="playback.cursor.value"
        :snapshot-count="playback.snapshotCount.value"
        :is-playing="playback.isPlaying.value"
        :is-at-start="playback.isAtStart.value"
        :is-at-end="playback.isAtEnd.value"
        @play="player.play()"
        @pause="player.pause()"
        @rewind="rewind"
        @step-forward="player.stepForward()"
        @switch-side="switchSide"
      />
    </template>

    <template #board-additional>
      <ReplayControls
        v-if="!isNewScreen"
        :cursor="playback.cursor.value"
        :snapshot-count="playback.snapshotCount.value"
        :is-playing="playback.isPlaying.value"
        :is-at-start="playback.isAtStart.value"
        :is-at-end="playback.isAtEnd.value"
        :watched-player-name="watchedPlayerName"
        @play="player.play()"
        @pause="player.pause()"
        @rewind="rewind"
        @step-forward="player.stepForward()"
        @switch-side="switchSide"
      />
    </template>
  </component>
</template>
