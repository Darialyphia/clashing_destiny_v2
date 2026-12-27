<script setup lang="ts">
import { useClientSession } from '@/auth/composables/useClientSession';
import { localMatch } from '@/client-v2/local-match';
import AIGame from '@/game/components/AIGame.vue';
import Sandbox from '@/game/components/Sandbox.vue';
import ReplayGame from '@/replay/components/ReplayGame.vue';
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import FancyButton from '@/ui/components/FancyButton.vue';

// Out of the shell of the UI revamp: the board has its own way to fit the window.
definePage({
  name: 'ClientV2Match',
  meta: {
    requiresAuth: true
  }
});

provideUserSettings();
useClientSession();

const router = useRouter();
const match = localMatch.value;
// it can be several megabytes, and a game that was left can't be resumed
localMatch.value = null;
const backToSetup = () =>
  router.replace(
    match
      ? { name: 'ClientV2Setup', params: { mode: match.kind } }
      : { name: 'ClientV2Modes' }
  );
// after a reload, for instance
if (!match) backToSetup();
</script>

<template>
  <div class="match">
    <AIGame
      v-if="match?.kind === 'solo'"
      :options="match.options"
      @play-again="backToSetup"
    />
    <Sandbox v-else-if="match?.kind === 'sandbox'" :players="match.players" />
    <ReplayGame v-else-if="match?.kind === 'watch'" :replay="match.replay">
      <template #actions>
        <FancyButton text="New game" class="w-full" @click="backToSetup" />
      </template>
    </ReplayGame>
  </div>
</template>

<style scoped lang="postcss">
.match {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  height: 100dvh;
}
</style>
