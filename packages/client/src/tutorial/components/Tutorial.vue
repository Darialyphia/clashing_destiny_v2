<script setup lang="ts">
import FancyButton from '@/ui/components/FancyButton.vue';
import GameScene from '@/game/components/GameScene.vue';
import GameSceneV2 from '@/game/components/GameSceneV2.vue';
import GameSettingsButton from '@/game/components/GameSettingsButton.vue';
import { provideTutorial } from '../../pages/client/tutorial/useTutorial';
import TutorialHighlight from './TutorialHighlight.vue';
import TutorialTextBox from './TutorialTextBox.vue';
import TutorialGesture from './TutorialGesture.vue';
import TutorialRetryButton from './TutorialRetryButton.vue';
import TutorialObjective from './TutorialObjective.vue';
import TutorialGuide from '../guide/TutorialGuide.vue';
import MissionEnd from '../guide/MissionEnd.vue';
import SingleBattlefield from '@/game/components/MinionZone/SingleBattlefield.vue';
import DoubleBattlefield from '@/game/components/MinionZone/DoubleBattlefield.vue';
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { useCompleteMission } from '../onboarding/useOnboarding';
import { isOnNewUi, useHomeRoute } from '@/shared/composables/useHomeRoute';
import { earnInstallInvite } from '@/shared/composables/useInstall';
import { useMusic } from '@/music/useMusic';
import { useToast } from '@/ui/composables/useToast';

const { missionId, options, nextMission } = defineProps<{
  missionId: string;
  options: Parameters<typeof provideTutorial>[0];
  nextMission?: string;
}>();

const { client, currentStepError, start, retry, gameKey, refusals } =
  provideTutorial(options);

provideUserSettings();
onMounted(start);
/** the redesigned one, see GameSceneV2 */
const isNewScreen = isOnNewUi();
if (isNewScreen) useMusic({ track: 'battle' });

const { completeMission } = useCompleteMission();
// a won mission is recorded as soon as the game ends, leaving mid-mission records nothing
const stopGameOverListener = client.value.fx.on(FX_EVENTS.GAME_OVER, event => {
  // both players win a draw, which doesn't complete a mission
  const isDraw = event.winners.length > 1;
  if (event.winners.includes(client.value.playerId) && !isDraw) {
    void completeMission(missionId);
    if (!nextMission) earnInstallInvite();
  }
});
onUnmounted(stopGameOverListener);

// the missions always oppose Argeon to Kaleos
const avatars = { p1: 'argeon', p2: 'kaleos' };

const router = useRouter();
const home = useHomeRoute();
const { add: addToast } = useToast();
const isSkipping = ref(false);
const onSkip = async () => {
  isSkipping.value = true;
  try {
    const isRecorded = await completeMission(missionId);
    if (!isRecorded) {
      addToast({
        title: 'Could not skip the mission',
        description: 'Your progress could not be saved, please try again.',
        variant: 'error'
      });
      return;
    }
    await router.push(
      nextMission
        ? { name: 'TutorialMission', params: { id: nextMission } }
        : home.value
    );
  } finally {
    isSkipping.value = false;
  }
};

const isRetrying = ref(false);
const onRetry = async () => {
  isRetrying.value = true;
  try {
    await retry();
  } finally {
    isRetrying.value = false;
  }
};
</script>

<template>
  <!-- keyed so the game over screen goes away after a retry -->
  <GameSceneV2
    v-if="client.isReady && isNewScreen"
    :key="gameKey"
    :options="{ teachingMode: false }"
    :avatars="avatars"
    :is-single="options.boardType === 'single'"
    :refusals="refusals"
  >
    <template #menu>
      <GameSettingsButton />
      <FancyButton
        text="Skip Mission"
        class="w-full"
        :is-loading="isSkipping"
        @click="onSkip"
      />
      <FancyButton text="Quit" class="w-full" variant="error" :to="home" />
    </template>
    <template #over>
      <TutorialGuide :is-single="options.boardType === 'single'" />
    </template>
    <template #game-over="{ hasWon, isDraw }">
      <MissionEnd
        :has-won="hasWon && !isDraw"
        :is-draw="isDraw"
        :next-mission="nextMission"
        :is-retrying="isRetrying"
        @retry="onRetry"
      />
    </template>
  </GameSceneV2>
  <GameScene
    v-else-if="client.isReady"
    :key="`current-${gameKey}`"
    :options="{ teachingMode: false }"
    :avatars="avatars"
  >
    <template #menu>
      <GameSettingsButton />
      <FancyButton
        text="Skip Mission"
        class="w-full"
        :is-loading="isSkipping"
        @click="onSkip"
      />
      <FancyButton text="Quit" class="w-full" variant="error" :to="home" />
    </template>

    <template #battlefield>
      <DoubleBattlefield v-if="options.boardType === 'double'" />
      <SingleBattlefield v-else />
    </template>

    <template #game-over="{ hasWon, isDraw }">
      <p class="game-over-title">
        {{ hasWon && !isDraw ? 'Mission complete!' : 'Mission failed.' }}
      </p>
      <div class="game-over-actions">
        <FancyButton
          v-if="hasWon && !isDraw && nextMission"
          text="Next Mission"
          :to="{ name: 'TutorialMission', params: { id: nextMission } }"
        />
        <FancyButton
          v-if="!hasWon || isDraw"
          text="Retry"
          variant="error"
          :is-loading="isRetrying"
          @click="onRetry"
        />
        <FancyButton text="Main Menu" :to="home" />
      </div>
    </template>
  </GameScene>
  <template v-if="!isNewScreen">
    <TutorialHighlight />

    <Transition>
      <div v-if="currentStepError" class="tutorial-error">
        {{ currentStepError }}
      </div>
    </Transition>

    <TutorialObjective />
    <TutorialTextBox />
    <TutorialGesture />
    <TutorialRetryButton />
  </template>
</template>

<style scoped lang="postcss">
/* GameScene's scoped styles don't reach slot content */
.game-over-title {
  color: white;
}

.game-over-actions {
  display: flex;
  gap: var(--size-4);
  margin-block-start: var(--size-6);
}

.tutorial-error {
  z-index: 10;
  position: fixed;
  left: 50%;
  top: var(--size-10);
  max-width: var(--size-md);
  translate: -50% 0;
  font-size: var(--font-size-4);
  color: var(--red-6);
  font-weight: var(--font-weight-9);
  -webkit-text-stroke: 4px black;
  paint-order: stroke fill;

  &.v-enter-active,
  &.v-leave-active {
    transition: opacity 0.2s;
  }
  &.v-enter-from,
  &.v-leave-to {
    opacity: 0;
  }
}
</style>
