<script setup lang="ts">
import { useGameUi } from '../composables/useGameClient';

defineOptions({
  inheritAttrs: false
});
// the opponent has passed: passing now ends the turn
const { endsTurn = false } = defineProps<{ endsTurn?: boolean }>();
const ui = useGameUi();

const passAction = computed(() => {
  return ui.value.globalActions.find(action => action.id === 'pass');
});

const onClick = () => {
  if (!passAction.value) return;
  passAction.value?.onClick();
};

const attrs = useAttrs();
</script>

<template>
  <div
    v-if="ui.displayedElements.passButton"
    v-bind="attrs"
    class="pass-button-wrapper"
  >
    <!-- the initiative changing hands stamps the new state in: your move is hard to miss -->
    <Transition name="stamp">
      <button
        v-if="passAction"
        :disabled="passAction.isDisabled"
        class="pass-button"
        :class="{ 'ends-turn': endsTurn && !passAction.isDisabled }"
        :aria-label="endsTurn ? 'Pass and end the turn' : 'Pass'"
        :id="ui.DOMSelectors.passButton.id"
        @click="onClick"
      />
      <div v-else class="enemy-turn-indicator" />
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
.pass-button-wrapper {
  position: relative;
  display: grid;
  place-items: center;

  /* the outgoing state fades where the incoming one lands */
  > * {
    grid-area: 1 / 1;
  }
}

/* a light sweeps across the button, cut to its shape */
.pass-button::after,
.enemy-turn-indicator::after {
  content: '';
  position: absolute;
  inset: 0;
  mask: var(--shape) no-repeat center / 100% 100%;
  background: linear-gradient(
      110deg,
      transparent 44%,
      rgba(255, 255, 255, 0.7) 50%,
      transparent 56%
    )
    no-repeat;
  background-size: 300% 100%;
  background-position: 150% 0;
  pointer-events: none;
}

@keyframes stamp-in {
  0% {
    opacity: 0;
    scale: 1.7;
    filter: brightness(3);
  }
  45% {
    opacity: 1;
    scale: 0.92;
    filter: brightness(1.8);
  }
  70% {
    scale: 1.05;
  }
  100% {
    scale: 1;
    filter: brightness(1);
  }
}

@keyframes stamp-shine {
  from {
    background-position: 150% 0;
  }
  to {
    background-position: -50% 0;
  }
}

.stamp-enter-active {
  animation: stamp-in 0.45s var(--ease-out-3) both;
  &::after {
    animation: stamp-shine 0.7s 0.2s ease-in-out both;
  }
  @media (prefers-reduced-motion: reduce) {
    animation: fade-in 0.3s ease both;
  }
}
.stamp-leave-active {
  transition: opacity 0.15s ease;
}
.stamp-leave-to {
  opacity: 0;
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

.pass-button {
  --shape: url(@/assets/ui/pass-button.png);
  position: relative;
  width: 152px;
  height: 55px;
  background: url(@/assets/ui/pass-button.png);
  color: transparent;
  transition: filter 0.3s ease;
  &:hover {
    filter: brightness(1.2) drop-shadow(0 0 12px lime);
  }
  &:disabled {
    filter: grayscale(100%) brightness(0.8);
  }
  &.ends-turn {
    --shape: url(@/assets/ui/end-turn-button.png);
    width: 212px;
    background: url(@/assets/ui/end-turn-button.png);
  }
  &.ends-turn:not(:hover):not(.stamp-enter-active) {
    animation: ends-turn-pulse 1.6s ease-in-out infinite;
  }
}

@keyframes ends-turn-pulse {
  50% {
    filter: brightness(1.15) drop-shadow(0 0 10px #ffb270);
  }
}

.enemy-turn-indicator {
  --shape: url(@/assets/ui/enemy-turn.png);
  position: relative;
  width: 203px;
  height: 55px;
  background: url(@/assets/ui/enemy-turn.png);
  color: transparent;
  transition: filter 0.3s ease;
}
</style>
