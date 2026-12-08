<script setup lang="ts">
import OnboardingPanel from './OnboardingPanel.vue';
import { useOnboardingProgress } from './useOnboarding';

const { progress } = useOnboardingProgress();
</script>

<template>
  <Transition appear>
    <div
      v-if="progress && !progress.isComplete"
      class="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-mission-title"
    >
      <OnboardingPanel :progress="progress" />
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
.onboarding-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: grid;
  place-items: center;
  padding: var(--size-4);
  background: radial-gradient(
    circle at center,
    hsl(0 0% 0% / 0.35),
    hsl(0 0% 0% / 0.85)
  );
  backdrop-filter: blur(12px);

  &.v-enter-active,
  &.v-leave-active {
    transition: opacity 0.4s var(--ease-3);
  }
  &.v-enter-from,
  &.v-leave-to {
    opacity: 0;
  }
}
</style>
