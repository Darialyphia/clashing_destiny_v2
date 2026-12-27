<script setup lang="ts">
import { GAME_STATUS } from '@game/api';
import { useClientSession } from '@/auth/composables/useClientSession';
import { useMe } from '@/auth/composables/useMe';
import GameNotice from '@/client-v2/game/GameNotice.vue';
import OnlineGame from '@/client-v2/game/OnlineGame.vue';
import { rememberHome } from '@/shared/composables/useHomeRoute';
import { provideUserSettings } from '@/shared/composables/useUserSettings';

// Out of the shell of the UI revamp: the board has its own way to fit the window.
definePage({
  name: 'ClientV2Game',
  meta: {
    requiresAuth: true
  }
});

rememberHome('ClientV2Home');
provideUserSettings();
useClientSession();

const { data: me } = useMe();
const game = computed(() => me.value?.currentGame);
</script>

<template>
  <div class="page">
    <GameNotice v-if="me && !game" title="You are not in a game" />
    <GameNotice
      v-else-if="game?.status === GAME_STATUS.CANCELLED"
      title="The game was cancelled"
    />
    <OnlineGame
      v-else-if="game"
      :key="game.id"
      :game-id="game.id"
      :status="game.status"
    />
  </div>
</template>

<style scoped lang="postcss">
.page {
  height: 100dvh;
  background: #100e13;
}
</style>
