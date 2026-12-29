<script setup lang="ts">
import { useTutorial } from '@/pages/client/tutorial/useTutorial';
import GuideGesture from './GuideGesture.vue';
import GuideHighlight from './GuideHighlight.vue';
import GuideManaCount from './GuideManaCount.vue';
import GuidePaths from './GuidePaths.vue';
import GuideRules from './GuideRules.vue';
import GuideSpeech from './GuideSpeech.vue';
import { provideGuide } from './useGuide';

defineProps<{
  /** a single battlefield leaves room on its sides */
  isSingle: boolean;
}>();

/** What a mission adds to the redesigned game screen: goes over the board, see GameSceneV2. */
const {
  currentStepError,
  failureReason,
  isCurrentStepFailed,
  isGameOver,
  objective,
  retry
} = useTutorial();
provideGuide();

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
  <GuideHighlight />
  <GuideManaCount />
  <GuidePaths />
  <!-- keyed by its text: another objective comes in again and catches the eye -->
  <Transition name="objective" mode="out-in">
    <div
      v-if="objective && !isGameOver"
      :key="objective"
      class="objective plaque px-cut"
    >
      <strong>Objective</strong>
      <!-- eslint-disable-next-line vue/no-v-html -->
      <p v-html="objective" />
    </div>
  </Transition>
  <GuideRules :is-single="isSingle" />
  <GuideSpeech :is-single="isSingle" />
  <GuideGesture />
  <Transition name="notice">
    <p
      v-if="currentStepError && !isCurrentStepFailed"
      class="notice plaque px-cut"
      role="alert"
    >
      <b>{{ currentStepError }}</b>
    </p>
  </Transition>
  <Transition name="notice">
    <!-- the end of the game has a way to try again too -->
    <div v-if="isCurrentStepFailed && !isGameOver" class="failed">
      <h2>{{ failureReason ? 'Not this time' : 'Mission failed' }}</h2>
      <!-- eslint-disable-next-line vue/no-v-html -->
      <p v-if="failureReason" v-html="failureReason" />
      <button
        class="btn is-main px-cut"
        :disabled="isRetrying"
        @click="onRetry"
      >
        Try again
      </button>
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
/* between the opponent's base and the buttons */
.battle .objective {
  position: absolute;
  z-index: 21;
  top: calc(var(--u) * 24);
  right: calc(var(--safe-right) + var(--u) * 164);
  width: calc(var(--u) * 268);
  padding: 0.7em 1em;
  font-size: calc(var(--u) * 18);
  line-height: 1.3;
  pointer-events: none;
  strong {
    display: block;
    font: 700 1.2em / 1.1 var(--display);
    color: var(--gold);
  }
  p {
    margin: 0.2em 0 0;
    font-size: inherit;
    text-wrap: pretty;
  }
}
.battle.is-phone .objective {
  top: calc(var(--u) * 5);
  right: calc(var(--safe-right) + var(--u) * 86);
  width: calc(var(--u) * 106);
  padding: 0.5em 0.7em;
  font-size: calc(var(--u) * 10.5);
  line-height: 1.2;
}
/* over the top of the hand, clear of the units */
.battle .notice {
  position: absolute;
  z-index: 36;
  left: 50%;
  bottom: calc(var(--u) * 196);
  translate: -50% 0;
  margin: 0;
  padding: 0.55em 1.5em;
  --trim: #ff9d86;
  --trim-deep: #9c3b3b;
  font: 600 calc(var(--u) * 26) / 1.2 var(--display);
  color: #ffd9c2;
  pointer-events: none;
  b {
    font-weight: inherit;
  }
}
.battle.is-phone .notice {
  bottom: auto;
  top: calc(var(--u) * 4);
  font-size: calc(var(--u) * 15);
}
.failed {
  position: absolute;
  z-index: 45;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 1em;
  font-size: calc(var(--u) * 26);
  background: #0d0a11f2;
  .is-phone & {
    font-size: calc(var(--u) * 16);
  }
  h2 {
    margin: 0;
    font-size: 2.6em;
    color: #ffd9c2;
  }
  p {
    max-width: 26em;
    margin: 0;
    font-size: inherit;
    line-height: 1.35;
    text-align: center;
    text-wrap: balance;
  }
}
.failed p :deep(b) {
  color: #ffd76e;
}

.objective-enter-active,
.objective-leave-active,
.notice-enter-active,
.notice-leave-active {
  transition:
    opacity 0.2s ease,
    scale 0.25s var(--ease-out-3);
}
.objective-enter-from {
  opacity: 0;
  scale: 1.12;
}
.notice-enter-from {
  opacity: 0;
  scale: 0.94;
}
.objective-leave-to,
.notice-leave-to {
  opacity: 0;
}
</style>
