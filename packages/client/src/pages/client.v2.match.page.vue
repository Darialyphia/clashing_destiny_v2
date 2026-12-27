<script setup lang="ts">
import { useClientSession } from '@/auth/composables/useClientSession';
import type { EndAction } from '@/client-v2/game/end-action';
import GameFrame from '@/client-v2/game/GameFrame.vue';
import GameOver from '@/client-v2/game/GameOver.vue';
import { toResult } from '@/client-v2/game/outcome';
import { useGameRun } from '@/client-v2/game/useGameRun';
import { localMatch, makeSeed } from '@/client-v2/local-match';
import AIGame from '@/game/components/AIGame.vue';
import Sandbox from '@/game/components/Sandbox.vue';
import ReplayGame from '@/replay/components/ReplayGame.vue';
import { rememberHome } from '@/shared/composables/useHomeRoute';
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import FancyButton from '@/ui/components/FancyButton.vue';

// Out of the shell of the UI revamp: the board has its own way to fit the window.
definePage({
  name: 'ClientV2Match',
  meta: {
    requiresAuth: true
  }
});

rememberHome('ClientV2Home');
provideUserSettings();
useClientSession();

const router = useRouter();
const match = shallowRef(localMatch.value);
// it can be several megabytes, and a game that was left can't be resumed
localMatch.value = null;
const backToSetup = () =>
  router.replace(
    match.value
      ? { name: 'ClientV2Setup', params: { mode: match.value.kind } }
      : { name: 'ClientV2Modes' }
  );
// after a reload, for instance
if (!match.value) backToSetup();

const { isReady, isIntroVisible, ending, restart } = useGameRun();
const leftPlayerId = computed(() => {
  if (!match.value) return '';
  if (match.value.kind === 'solo') return match.value.options.playerId;
  return match.value.kind === 'sandbox'
    ? match.value.players[0].id
    : match.value.replay.initialState.players[0].id;
});
const result = computed(
  () => ending.value && toResult(ending.value, leftPlayerId.value)
);

// --- what comes after
const round = ref(0);
const again = () => {
  if (match.value?.kind === 'solo') {
    const { options } = match.value;
    match.value = {
      ...match.value,
      options: { ...options, rngSeed: makeSeed('singleplayer') }
    };
  }
  round.value++;
  // the same game again needs no introduction
  restart({ hasIntro: match.value?.kind !== 'watch' });
};
const goHome = () => router.push({ name: 'ClientV2Home' });
const mainAction = computed<EndAction>(() => ({
  label: match.value?.kind === 'watch' ? 'Watch again' : 'Play again',
  run: again,
  isRematch: true
}));
const otherActions: EndAction[] = [
  { label: 'Change decks', run: backToSetup },
  { label: 'Back to home', run: goHome }
];
</script>

<template>
  <GameFrame
    v-if="match"
    v-model:is-intro-visible="isIntroVisible"
    :fighters="match.fighters"
    :is-ready="isReady"
    :is-over="!!result"
  >
    <template #board>
      <AIGame
        v-if="match.kind === 'solo'"
        :key="round"
        :options="match.options"
        is-new-screen
      />
      <Sandbox
        v-else-if="match.kind === 'sandbox'"
        :key="round"
        :players="match.players"
        is-new-screen
      />
      <ReplayGame v-else :key="round" :replay="match.replay" is-new-screen>
        <template #actions>
          <FancyButton text="New game" class="w-full" @click="backToSetup" />
        </template>
      </ReplayGame>
    </template>
    <template #end>
      <GameOver
        v-if="result"
        :fighters="match.fighters"
        :result="result"
        :is-neutral="match.kind !== 'solo'"
        :main-action="mainAction"
        :other-actions="otherActions"
        @leave="goHome"
      />
    </template>
  </GameFrame>
  <div v-else />
</template>
