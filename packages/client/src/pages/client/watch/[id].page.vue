<script setup lang="ts">
import SpectatorGame from '@/game/components/SpectatorGame.vue';
import { useGameInfos } from '@/game/composables/useGameInfos';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import FancyButton from '@/ui/components/FancyButton.vue';
import { api, GAME_STATUS, type GameId, type UserId } from '@game/api';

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
</script>

<template>
  <div v-if="error" class="h-screen flex flex-col items-center justify-center">
    <p class="c-red-6">{{ (error as any).data }}</p>
    <RouterLink :to="{ name: 'ClientHome' }" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>

  <div v-else-if="gameInfos?.status === GAME_STATUS.CANCELLED">
    The game was cancelled.
    <FancyButton text="Back to Home" :to="{ name: 'ClientHome' }" />
  </div>
  <div v-else-if="gameInfos?.status === GAME_STATUS.FINISHED">
    <p>The game has finished</p>
    <RouterLink :to="{ name: 'ClientHome' }" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>
  <p v-else-if="gameInfos?.status === GAME_STATUS.INITIALIZING">
    The game is being prepared...
  </p>
  <div
    v-else-if="access && !access.canSpectate"
    class="h-screen flex flex-col items-center justify-center gap-4"
  >
    <p>{{ access.reason }}</p>
    <RouterLink :to="{ name: 'ClientHome' }" custom v-slot="{ navigate, href }">
      <FancyButton :href="href" text="Back to Home" @click="navigate" />
    </RouterLink>
  </div>
  <SpectatorGame
    v-else-if="gameInfos && access"
    :key="JSON.stringify(access.perspective)"
    :game="gameInfos"
    :perspective="access.perspective"
  />
</template>
