<script setup lang="ts">
import type { GameId } from '@game/api';
import { useMusic } from '@/music/useMusic';
import { isOnNewUi } from '@/shared/composables/useHomeRoute';
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import FancyButton from '@/ui/components/FancyButton.vue';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import ReplayGame from '@/replay/components/ReplayGame.vue';
import { useReplay } from '@/replay/composables/useReplay';

// not under /client: replays are public, anyone with the link can watch one without an account
definePage({
  name: 'Replay'
});

const route = useRoute<'Replay'>();
const gameId = computed(() => route.params.id as GameId);

// the game sounds read the volume from the settings, the defaults when logged out
provideUserSettings();

const replay = useReplay(gameId);
const isNewScreen = isOnNewUi();
if (isNewScreen) useMusic({ track: 'battle' });
</script>

<template>
  <!-- keyed so another replay starts from scratch instead of reusing this one's player -->
  <ReplayGame
    v-if="replay.status === 'ready'"
    :key="gameId"
    :replay="replay.replay"
    :is-new-screen="isNewScreen"
  />
  <div v-else class="page">
    <section class="surface px-8 text-center flex flex-col items-center">
      <UiSpinner v-if="replay.status === 'loading'" />
      <template v-else>
        <h1 v-if="replay.status === 'missing'">Replay not found</h1>
        <h1 v-else-if="replay.status === 'incompatible'">Replay unavailable</h1>
        <h1 v-else>Something went wrong</h1>

        <p v-if="replay.status === 'missing'">This game has no replay.</p>
        <p v-else-if="replay.status === 'incompatible'">
          This replay was recorded with an older version of the game and can no
          longer be played.
        </p>
        <p v-else>The replay could not be loaded. Please try again later.</p>

        <FancyButton text="Back to Home" :to="{ name: 'Home' }" class="mt-4" />
      </template>
    </section>
  </div>
</template>

<style scoped lang="postcss">
.page {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100dvh;
  font-size: var(--font-size-2);
}

h1 {
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-7);
  margin-block-end: var(--size-3);
}
</style>
