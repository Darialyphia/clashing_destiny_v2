<script setup lang="ts">
import type { NetworkAdapter } from '@game/engine/src/client/client';
import { provideGameClient } from '../composables/useGameClient';
import { useFxAdapter } from '../composables/useFxAdapter';
import GameScene from './GameScene.vue';
import GameSettingsButton from './GameSettingsButton.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import type { GameInfos, SpectatorPerspective } from '@game/api';
import { useSpectatorSocket } from '../composables/useSpectatorSocket';
import type { PlayerClockState } from '../composables/useGameSocket';
import DoubleBattlefield from './MinionZone/DoubleBattlefield.vue';

const { game, perspective } = defineProps<{
  game: GameInfos;
  perspective: SpectatorPerspective;
}>();

const emit = defineEmits<{ ready: [] }>();

// the server streams what this perspective sees: a friend's side keeps their opponent's hand hidden
const watchedPlayerId =
  perspective.kind === 'player' ? perspective.playerId : undefined;

const socket = useSpectatorSocket(game.id, watchedPlayerId);
const networkAdapter: NetworkAdapter = {
  dispatch: () => {},
  subscribe(cb) {
    socket.value.on('gameSnapshot', cb);
  },
  resync() {
    return socket.value.emitWithAck('gameResync');
  }
};

const fxAdapter = useFxAdapter();

const { client } = provideGameClient({
  networkAdapter,
  fxAdapter,
  gameType: 'online',
  playerId: watchedPlayerId ?? game.players[0].user.id,
  isSpectator: true
});

socket.value.on('gameInitialState', async state => {
  await client.value.initialize(state.snapshot, state.history, state.events);
});

// the server only sends the initial state once every player has joined
watch(
  () => client.value.isReady,
  isReady => {
    if (isReady) emit('ready');
  }
);

const clocks = ref<{
  [playerId: string]: PlayerClockState;
}>({});

socket.value.on('clockUpdate', updatedClocks => {
  clocks.value = updatedClocks;
});
</script>

<template>
  <GameScene
    v-if="client.isReady"
    :clocks="clocks"
    :options="{
      teachingMode: perspective.kind === 'omniscient'
    }"
  >
    <template #menu>
      <GameSettingsButton />
      <FancyButton
        text="Surrender"
        variant="error"
        class="w-full"
        @click="client.surrender()"
      />
    </template>

    <template #battlefield>
      <DoubleBattlefield :clocks="clocks" />
    </template>
  </GameScene>
</template>
