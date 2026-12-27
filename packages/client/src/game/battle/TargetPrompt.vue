<script setup lang="ts">
import { useTargeting } from './useTargeting';

/** What the player is asked to pick on the board, and how much of it is left. */
const { current: request, picked, decline } = useTargeting();
</script>

<template>
  <Transition name="prompt">
    <p v-if="request" class="px-cut plaque prompt" role="status">
      <b>{{ request.label }}</b>
      <span v-if="request.count && request.count > 1" class="count">
        {{ picked.length }} / {{ request.count }}
      </span>
      <!-- the button of the turn is the way out, unless it's needed to confirm -->
      <button v-if="request.canConfirm && request.decline" @click="decline">
        {{ request.decline }}
      </button>
    </p>
  </Transition>
</template>

<style scoped lang="postcss">
/* clear of the units: under them, over the hand that went down, or above them on a phone */
.battle .prompt {
  position: absolute;
  z-index: 8;
  left: 50%;
  bottom: calc(var(--u) * 172);
  translate: -50% 0;
  display: flex;
  gap: 0.8em;
  margin: 0;
  padding: 0.55em 1.5em;
  white-space: nowrap;
  font: 600 1.6em / 1.2 var(--display);
  color: #d8f6ff;
  pointer-events: none;
}
.battle.is-phone .prompt {
  bottom: auto;
  top: calc(var(--u) * 2);
  padding: 0.2em 1.2em;
  font-size: 1.05em;
}
b {
  font-weight: inherit;
}
button {
  pointer-events: auto;
  text-decoration: underline;
}
.count {
  color: var(--gold);
}
.prompt-enter-active,
.prompt-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.2s var(--ease-out-3);
}
.prompt-enter-from {
  opacity: 0;
  transform: translateY(40%);
}
.prompt-leave-to {
  opacity: 0;
}
</style>
