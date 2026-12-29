<script setup lang="ts">
import { isDefined } from '@game/shared';
import type { NetworkAdapter } from '@game/engine/src/client/client';
import { useGameSocket } from '../composables/useGameSocket';
import type { PlayerClockState } from '../composables/useGameSocket';
import { provideGameClient } from '../composables/useGameClient';
import { useFxAdapter } from '../composables/useFxAdapter';
import { useMe } from '@/auth/composables/useMe';
import GameScene from './GameScene.vue';
import GameSceneV2 from './GameSceneV2.vue';
import GameSettingsButton from './GameSettingsButton.vue';
import { provideEmotes } from '../composables/useEmotes';
import { useAutoPass } from '../composables/useAutoPass';
import { useInitiativeNotification } from '../composables/useInitiativeNotification';
import GameOverScreen from './GameOverScreen.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import UiModal from '@/ui/components/UiModal.vue';
import DoubleBattlefield from './MinionZone/DoubleBattlefield.vue';

const { isNewScreen = false } = defineProps<{
  /** the redesigned one, see GameSceneV2 */
  isNewScreen?: boolean;
}>();
const emit = defineEmits<{ ready: []; failed: [] }>();

const { data: me } = useMe();
const { socket, socketError } = useGameSocket();
const networkAdapter: NetworkAdapter = {
  dispatch: input => {
    socket.value.emit('gameInput', input);
  },
  subscribe(cb) {
    socket.value.on('gameSnapshot', cb);
  },
  resync() {
    return socket.value.emitWithAck('gameResync');
  }
};

const fxAdapter = useFxAdapter();

const { client, playerId } = provideGameClient({
  networkAdapter,
  fxAdapter,
  gameType: 'online',
  playerId: me.value!.id,
  isSpectator: false
});
useAutoPass({ client, playerId });
useInitiativeNotification({ client, playerId });
provideEmotes({
  gameId: me.value!.currentGame!.id,
  subscribe: cb => {
    socket.value.on('emote', cb);
  },
  // one that can't be sent now would make no sense later
  send: emoteId => {
    socket.value.volatile.emit('emote', emoteId);
  }
});

socket.value.on('gameInitialState', async state => {
  console.log('Received initial game state', state);
  await client.value.initialize(state.snapshot, state.history, state.events);
});

// the server only sends the initial state once every player has joined
watch(
  () => client.value.isReady,
  isReady => {
    if (isReady) emit('ready');
  }
);
watch(socketError, error => {
  if (error) emit('failed');
});

const clocks = ref<{
  [playerId: string]: PlayerClockState;
}>({});

socket.value.on('clockUpdate', updatedClocks => {
  clocks.value = updatedClocks;
});
</script>

<template>
  <component
    :is="isNewScreen ? GameSceneV2 : GameScene"
    v-if="client.isReady"
    :clocks="clocks"
    :options="{
      teachingMode: me.currentGame?.options.teachingMode || false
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

    <template #game-over="{ hasWon }">
      <GameOverScreen
        v-if="me?.currentGame"
        :game-id="me.currentGame.id"
        :has-won="hasWon"
      />
    </template>

    <template #battlefield>
      <DoubleBattlefield :clocks="clocks" />
    </template>
  </component>
  <UiModal
    :is-opened="isDefined(socketError)"
    title="Connection Error"
    description="''"
  >
    <p v-if="socketError">{{ socketError }}</p>
    <p>Try Refreshing your browser.</p>
  </UiModal>
</template>
