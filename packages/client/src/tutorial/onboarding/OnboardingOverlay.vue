<script setup lang="ts">
import FancyButton from '@/ui/components/FancyButton.vue';
import { useOnboardingProgress } from './useOnboarding';

const { progress } = useOnboardingProgress();
</script>

<template>
  <Transition>
    <div
      v-if="progress && !progress.isComplete"
      class="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <section class="surface">
        <h2 id="onboarding-title">Welcome, Commander</h2>
        <p>
          Complete the tutorial missions to learn the game.
          {{ progress.completedCount }} / {{ progress.missions.length }}
          done.
        </p>

        <ol>
          <li
            v-for="mission in progress.missions"
            :key="mission.id"
            :class="{
              'is-completed': mission.isCompleted,
              'is-next': mission.id === progress.nextMission?.id
            }"
          >
            <span class="status" aria-hidden="true">
              {{ mission.isCompleted ? '✓' : '' }}
            </span>
            {{ mission.name }}
            <span v-if="mission.isCompleted" class="sr-only">(done)</span>
          </li>
        </ol>

        <FancyButton
          v-if="progress.nextMission"
          text="Play next mission"
          class="w-full"
          :to="{
            name: 'TutorialMission',
            params: { id: progress.nextMission.id }
          }"
        />
      </section>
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
  backdrop-filter: blur(25px) brightness(0.6);

  &.v-enter-active,
  &.v-leave-active {
    transition: opacity 0.3s;
  }
  &.v-enter-from,
  &.v-leave-to {
    opacity: 0;
  }
}

section {
  width: min(var(--size-md), 90vw);
  box-shadow: var(--shadow-4);
}

h2 {
  font-size: var(--font-size-5);
  font-weight: var(--font-weight-6);
  font-family: 'Cinzel Decorative', serif;
  color: var(--accent-9);
  margin-block-end: var(--size-3);
}

ol {
  list-style: none;
  padding: 0;
  margin-block: var(--size-5);
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
}

li {
  display: flex;
  align-items: center;
  gap: var(--size-3);
  padding: var(--size-2) var(--size-3);
  border-radius: var(--radius-2);
  background: var(--surface-2);
  border: 1px solid var(--surface-3);

  &.is-completed {
    opacity: 0.7;
  }

  &.is-next {
    border-color: var(--accent-6);
    font-weight: var(--font-weight-6);
  }
}

.status {
  display: grid;
  place-items: center;
  width: 1.5em;
  aspect-ratio: 1;
  border-radius: var(--radius-round);
  border: 1px solid var(--surface-3);
  color: var(--green-6);
}
</style>
