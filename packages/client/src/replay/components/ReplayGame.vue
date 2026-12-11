<script setup lang="ts">
import { ReplayPlayer } from '@game/engine/src/client/replay-player';
import type { GameReplay } from '@game/engine/src/game/replay';
import { provideGameClient } from '@/game/composables/useGameClient';
import { useFxAdapter } from '@/game/composables/useFxAdapter';
import GameScene from '@/game/components/GameScene.vue';
import DoubleBattlefield from '@/game/components/MinionZone/DoubleBattlefield.vue';
import { useReplayPlayer } from '../composables/useReplayPlayer';
import ReplayControls from './ReplayControls.vue';
import ReplayGameOver from './ReplayGameOver.vue';

const { replay } = defineProps<{ replay: GameReplay }>();

const player = new ReplayPlayer(replay);

// the viewer is a spectator: the client sends no input and offers no action
const { client } = provideGameClient({
  networkAdapter: player.networkAdapter,
  fxAdapter: useFxAdapter(),
  gameType: 'online',
  // watched from the first player's side, every card revealed
  playerId: replay.initialState.players[0].id,
  isSpectator: true
});

const playback = useReplayPlayer(player);

// the game scene only shows the game over screen once, so it is remounted when rewinding
const sceneKey = ref(0);
const rewind = async () => {
  await player.rewind();
  sceneKey.value++;
};
const watchAgain = async () => {
  await rewind();
  player.play();
};

onMounted(async () => {
  await player.initialize(client.value);
  // the fx of the first snapshots need the board to be rendered
  await nextTick();
  player.play();
});
</script>

<template>
  <GameScene v-if="client.isReady" :key="sceneKey" :options="{ teachingMode: true }">
    <template #battlefield>
      <DoubleBattlefield />
    </template>

    <template #game-over="{ hasWon }">
      <ReplayGameOver :has-won="hasWon" @watch-again="watchAgain" />
    </template>

    <template #board-additional>
      <ReplayControls
        :cursor="playback.cursor.value"
        :snapshot-count="playback.snapshotCount.value"
        :is-playing="playback.isPlaying.value"
        :is-at-start="playback.isAtStart.value"
        :is-at-end="playback.isAtEnd.value"
        @play="player.play()"
        @pause="player.pause()"
        @rewind="rewind"
        @step-forward="player.stepForward()"
      />
    </template>
  </GameScene>
</template>
