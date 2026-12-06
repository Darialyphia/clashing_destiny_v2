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
  </div>
</template>

<style scoped lang="postcss">
.pass-button-wrapper {
  position: relative;
  display: grid;
  place-items: center;
}

.pass-button {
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
    width: 212px;
    background: url(@/assets/ui/end-turn-button.png);
  }
  &.ends-turn:not(:hover) {
    animation: ends-turn-pulse 1.6s ease-in-out infinite;
  }
}

@keyframes ends-turn-pulse {
  50% {
    filter: brightness(1.15) drop-shadow(0 0 10px #ffb270);
  }
}

.enemy-turn-indicator {
  width: 203px;
  height: 55px;
  background: url(@/assets/ui/enemy-turn.png);
  color: transparent;
  transition: filter 0.3s ease;
}
</style>
