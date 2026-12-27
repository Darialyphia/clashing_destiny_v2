<script setup lang="ts">
import { GAME_TYPES, type GameId, type GameStatus } from '@game/api';
import { useMe } from '@/auth/composables/useMe';
import PVPGame from '@/game/components/PVPGame.vue';
import { usePlayAgain } from '@/matchmaking/composables';
import type { EndAction } from './end-action';
import GameFrame from './GameFrame.vue';
import GameOver from './GameOver.vue';
import OpponentActions from './OpponentActions.vue';
import { useOnlineGame } from './useOnlineGame';

/** The game the player is in. */
const { gameId, status } = defineProps<{
  gameId: GameId;
  status: GameStatus;
}>();

const router = useRouter();
const { data: me } = useMe();
const {
  infos,
  fighters,
  statusText,
  isReady,
  isIntroVisible,
  isBoardOpen,
  result,
  gold,
  mmr
} = useOnlineGame({
  gameId,
  status: computed(() => status),
  leftPlayerId: computed(() => me.value?.id)
});

const opponent = computed(
  () => infos.value?.players.find(({ user }) => user.id !== me.value?.id)?.user
);

// --- what comes after
// goes to the home, which shows the queue
const { mutate: playAgain, isLoading: isJoining } = usePlayAgain();
const goHome = () => router.push({ name: 'ClientV2Home' });
const home = { label: 'Back to home', run: goHome };
const mainAction = computed<EndAction>(() => {
  switch (infos.value?.type) {
    case GAME_TYPES.MATCHMAKING:
      return {
        label: 'Play again',
        run: () => playAgain({ gameId }),
        isRematch: true,
        isBusy: isJoining.value
      };
    case GAME_TYPES.LOBBY:
      return {
        label: 'Back to lobbies',
        run: () => router.push({ name: 'ClientV2Lobbies' })
      };
    default:
      return home;
  }
});
const otherActions = computed<EndAction[]>(() => [
  {
    label: 'Watch the replay',
    run: () => router.push({ name: 'Replay', params: { id: gameId } })
  },
  ...(mainAction.value === home ? [] : [home])
]);
</script>

<template>
  <GameFrame
    v-model:is-intro-visible="isIntroVisible"
    :fighters="fighters"
    :is-ready="isReady"
    :is-over="!!result"
    :status-text="statusText"
  >
    <template #board>
      <!-- when the connection fails, what is wrong is told over the board -->
      <PVPGame
        v-if="isBoardOpen"
        is-new-screen
        @failed="isIntroVisible = false"
      />
    </template>
    <template #end>
      <GameOver
        v-if="fighters && result"
        :fighters="fighters"
        :result="result"
        :main-action="mainAction"
        :other-actions="otherActions"
        :gold="gold"
        :mmr="mmr"
        @leave="goHome"
      >
        <template v-if="opponent" #opponent>
          <OpponentActions :user="opponent" />
        </template>
      </GameOver>
    </template>
  </GameFrame>
</template>
