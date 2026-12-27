<script setup lang="ts">
import { GAME_STATUS, type GameId, type SpectatorPerspective } from '@game/api';
import SpectatorGame from '@/game/components/SpectatorGame.vue';
import GameFrame from './GameFrame.vue';
import GameNotice from './GameNotice.vue';
import GameOver from './GameOver.vue';
import { useOnlineGame } from './useOnlineGame';

/** A game between other players, seen from the side of one of them or from both. */
const { gameId, perspective } = defineProps<{
  gameId: GameId;
  perspective: SpectatorPerspective;
}>();

const router = useRouter();
const {
  infos,
  status,
  fighters,
  statusText,
  isReady,
  isIntroVisible,
  isBoardOpen,
  result
} = useOnlineGame({
  gameId,
  // the watched player stands on the left, like on the board
  leftPlayerId: computed(() =>
    perspective.kind === 'player' ? perspective.playerId : null
  )
});

const goHome = () => router.push({ name: 'ClientV2Home' });
const mainAction = { label: 'Back to home', run: goHome };
const otherActions = [
  {
    label: 'Watch the replay',
    run: () => router.push({ name: 'Replay', params: { id: gameId } })
  }
];
</script>

<template>
  <GameNotice
    v-if="status === GAME_STATUS.CANCELLED"
    title="The game was cancelled"
  />
  <GameFrame
    v-else
    v-model:is-intro-visible="isIntroVisible"
    :fighters="fighters"
    :is-ready="isReady"
    :is-over="!!result"
    :status-text="statusText"
  >
    <template #board>
      <SpectatorGame
        v-if="infos && isBoardOpen"
        :game="infos"
        :perspective="perspective"
        is-new-screen
      />
    </template>
    <template #end>
      <GameOver
        v-if="fighters && result"
        :fighters="fighters"
        :result="result"
        is-neutral
        :main-action="mainAction"
        :other-actions="otherActions"
        @leave="goHome"
      />
    </template>
  </GameFrame>
</template>
