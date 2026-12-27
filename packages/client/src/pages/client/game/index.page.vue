<script setup lang="ts">
import { useMe } from '@/auth/composables/useMe';
import PVPGame from '@/game/components/PVPGame.vue';
import GameOverScreen from '@/game/components/GameOverScreen.vue';
import VersusScreen from '@/game/components/VersusScreen.vue';
import { useGameInfos } from '@/game/composables/useGameInfos';
import { useVersusScreen } from '@/game/composables/useVersusScreen';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import { GAME_STATUS } from '@game/api';

const homeRoute = useHomeRoute();

definePage({
  name: 'CurrentGame'
});

const { data: me } = useMe();

const gameId = computed(() => me.value?.currentGame?.id);
const { data: gameInfos } = useGameInfos(gameId);

// the player stands on the left, facing their opponent
const { players, statusText, isGameReady, isVisible } = useVersusScreen({
  gameId,
  gameInfos,
  status: computed(() => me.value?.currentGame?.status),
  leftPlayerId: computed(() => me.value?.id)
});
</script>

<template>
  <p v-if="!me">Loading player data...</p>
  <div v-else-if="!me?.currentGame">
    You have no ongoing game.
    <RouterLink :to="homeRoute" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>
  <div v-else-if="me.currentGame.status === GAME_STATUS.CANCELLED">
    The game was cancelled.
    <RouterLink :to="homeRoute" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>
  <div
    v-else-if="me.currentGame.status === GAME_STATUS.FINISHED"
    class="game-over-page"
  >
    <GameOverScreen :game-id="me.currentGame.id" />
  </div>
  <template v-else>
    <!-- the game server creates the room while the game initializes: it can't be joined before.
         On a connection failure, the gate opens anyway so the error modal can be seen -->
    <PVPGame
      v-if="me.currentGame.status !== GAME_STATUS.INITIALIZING"
      :key="me.currentGame.id"
      @ready="isGameReady = true"
      @failed="isGameReady = true"
    />
    <VersusScreen
      v-if="isVisible"
      :players="players"
      :is-ready="isGameReady"
      :status-text="statusText"
      @opened="isVisible = false"
    />
  </template>
</template>

<style scoped lang="postcss">
.game-over-page {
  display: grid;
  place-items: center;
  min-height: 100dvh;
}
</style>
