<script setup lang="ts">
import { useTutorial } from '../../pages/client/tutorial/useTutorial';

const { objective, isGameOver, client } = useTutorial();
</script>

<template>
  <!-- keyed by its text, so a changed objective comes in again and catches the eye.
       Hidden once the game is over, to leave the game over screen alone -->
  <Transition mode="out-in">
    <div
      v-if="objective && !isGameOver"
      :key="objective"
      class="tutorial-objective surface"
      :class="{ 'below-player': client.ui.displayedElements.playerInfos }"
    >
      <span class="label">Objective</span>
      <p v-html="objective" />
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
.tutorial-objective {
  /* above the board, under the modals (z-index 1 and 2) and the text boxes (3) */
  z-index: 0;
  position: fixed;
  top: var(--size-4);
  left: var(--size-4);
  max-width: var(--size-14);
  padding: var(--size-4) var(--size-6);
  color: white;
  font-size: var(--font-size-2);
  pointer-events: none;

  /* the opponent's infos are in the same corner */
  &.below-player {
    top: 115px;
    @media (max-width: 1600px), (max-height: 920px) {
      top: 85px;
    }
  }

  :global(b) {
    color: var(--primary);
  }

  &.v-enter-active,
  &.v-leave-active {
    transition:
      opacity 0.3s var(--ease-2),
      translate 0.3s var(--ease-2);
  }
  &.v-enter-from,
  &.v-leave-to {
    opacity: 0;
    translate: -1rem 0;
  }
}

.label {
  display: block;
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-7);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--primary);
}
</style>
