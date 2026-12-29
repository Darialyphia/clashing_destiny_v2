<script setup lang="ts">
import type { NetworkAdapter } from '@game/engine/src/client/client';
import { provideGameClient } from '../composables/useGameClient';
import { useFxAdapter } from '../composables/useFxAdapter';
import GameScene from './GameScene.vue';
import GameSceneV2 from './GameSceneV2.vue';
import GameSettingsButton from './GameSettingsButton.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import { useMe } from '@/auth/composables/useMe';
import { useLeaveLobby } from '@/lobby/composables/useLobby';
import type { GameInfos, SpectatorPerspective } from '@game/api';
import { provideEmotes } from '../composables/useEmotes';
import { useSpectatorSocket } from '../composables/useSpectatorSocket';
import type { PlayerClockState } from '../composables/useGameSocket';
import DoubleBattlefield from './MinionZone/DoubleBattlefield.vue';

const {
  game,
  perspective,
  isNewScreen = false
} = defineProps<{
  game: GameInfos;
  perspective: SpectatorPerspective;
  /** the redesigned one, see GameSceneV2 */
  isNewScreen?: boolean;
}>();

const emit = defineEmits<{ ready: [] }>();

// the server streams what this perspective sees: unless it is omniscient, the opponent's hand stays hidden
const socket = useSpectatorSocket(game.id, perspective.playerId);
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
  playerId: perspective.playerId,
  isSpectator: true
});

provideEmotes({
  gameId: game.id,
  subscribe: cb => {
    socket.value.on('emote', cb);
  }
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

const { data: me } = useMe();
const { mutate: leaveLobby } = useLeaveLobby();
const router = useRouter();

const stopWatching = async () => {
  // friends of the players watch without being in the game's lobby
  const lobby = me.value?.currentLobby;
  const watchedLobby = lobby?.gameId === game.id ? lobby : null;

  // leaving the lobby revokes the access to the game, so the page is left first
  await router.push({ name: watchedLobby ? 'Lobbies' : 'ClientHome' });
  if (watchedLobby) await leaveLobby({ lobbyId: watchedLobby.id });
};
</script>

<template>
  <component
    :is="isNewScreen ? GameSceneV2 : GameScene"
    v-if="client.isReady"
    :clocks="clocks"
    :options="{
      teachingMode: perspective.kind === 'omniscient'
    }"
  >
    <template #menu>
      <GameSettingsButton />
      <FancyButton
        text="Stop watching"
        variant="error"
        class="w-full"
        @click="stopWatching"
      />
    </template>

    <template #battlefield>
      <DoubleBattlefield :clocks="clocks" />
    </template>
  </component>
</template>
