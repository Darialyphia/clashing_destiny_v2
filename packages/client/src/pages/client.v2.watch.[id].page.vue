<script setup lang="ts">
import { api, type GameId, type UserId } from '@game/api';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import { useClientSession } from '@/auth/composables/useClientSession';
import GameNotice from '@/client-v2/game/GameNotice.vue';
import WatchedGame from '@/client-v2/game/WatchedGame.vue';
import { rememberHome } from '@/shared/composables/useHomeRoute';
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import { getErrorMessage } from '@/utils/formatters';

// Out of the shell of the UI revamp: the board has its own way to fit the window.
definePage({
  name: 'ClientV2Watch',
  meta: {
    requiresAuth: true
  }
});

rememberHome('ClientV2Home');
provideUserSettings();
useClientSession();

const route = useRoute<'ClientV2Watch'>();
const gameId = computed(() => route.params.id as GameId);

// friends watch from the side of the friend they picked, given in the url
const { data: access, error } = useAuthedQuery(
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
  <div class="page">
    <GameNotice v-if="error" title="This game can’t be watched">
      {{ getErrorMessage(error) }}
    </GameNotice>
    <GameNotice
      v-else-if="access && !access.canSpectate"
      title="This game can’t be watched"
    >
      {{ access.reason }}
    </GameNotice>
    <WatchedGame
      v-else-if="access?.canSpectate"
      :key="gameId + JSON.stringify(access.perspective)"
      :game-id="gameId"
      :perspective="access.perspective"
    />
  </div>
</template>

<style scoped lang="postcss">
.page {
  height: 100dvh;
  background: #100e13;
}
</style>
