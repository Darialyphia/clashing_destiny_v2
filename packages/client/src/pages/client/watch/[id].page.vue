<script setup lang="ts">
import SpectatorGame from '@/game/components/SpectatorGame.vue';
import VersusScreen from '@/game/components/VersusScreen.vue';
import { useGameInfos } from '@/game/composables/useGameInfos';
import { useVersusScreen } from '@/game/composables/useVersusScreen';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import { api, GAME_STATUS, type GameId, type UserId } from '@game/api';

const homeRoute = useHomeRoute();

definePage({
  name: 'WatchGame'
});

const route = useRoute<'WatchGame'>();

const gameId = computed(() => route.params.id as GameId);

const { data: gameInfos, error } = useGameInfos(gameId);

// friends watch from the side of the friend they picked, given in the url
const { data: access } = useAuthedQuery(
  api.games.spectatorAccess,
  computed(() => ({
    gameId: gameId.value,
    playerId:
      typeof route.query.player === 'string'
        ? (route.query.player as UserId)
        : undefined
  }))
);

// the watched player stands on the left, like on the board
const { players, statusText, isGameReady, isVisible } = useVersusScreen({
  gameId,
  gameInfos,
  status: computed(() => gameInfos.value?.status),
  leftPlayerId: computed(() =>
    access.value?.canSpectate && access.value.perspective.kind === 'player'
      ? access.value.perspective.playerId
      : undefined
  )
});
</script>

<template>
  <div v-if="error" class="h-screen flex flex-col items-center justify-center">
    <p class="c-red-6">{{ (error as any).data }}</p>
    <RouterLink :to="homeRoute" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>

  <div v-else-if="gameInfos?.status === GAME_STATUS.CANCELLED">
    The game was cancelled.
    <FancyButton text="Back to Home" :to="homeRoute" />
  </div>
  <div v-else-if="gameInfos?.status === GAME_STATUS.FINISHED">
    <p>The game has finished</p>
    <RouterLink :to="homeRoute" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>
  <div
    v-else-if="access && !access.canSpectate"
    class="h-screen flex flex-col items-center justify-center gap-4"
  >
    <p>{{ access.reason }}</p>
    <RouterLink :to="homeRoute" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>
  <template v-else>
    <!-- the game server creates the room while the game initializes: it can't be joined before -->
    <SpectatorGame
      v-if="
        gameInfos &&
        access?.canSpectate &&
        gameInfos.status !== GAME_STATUS.INITIALIZING
      "
      :key="JSON.stringify(access.perspective)"
      :game="gameInfos"
      :perspective="access.perspective"
      @ready="isGameReady = true"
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
