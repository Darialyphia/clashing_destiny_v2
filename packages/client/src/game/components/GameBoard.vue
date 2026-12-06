<script setup lang="ts">
import {
  useGameClient,
  useGameUi,
  useMyPlayer,
  useOpponentPlayer
} from '../composables/useGameClient';
import { useWindowSize } from '@vueuse/core';
import { config } from '@/utils/config';

const ui = useGameUi();
const { client } = useGameClient();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();

// the side of the player who can act is backlit
const hasInitiative = computed(() =>
  client.value.getActivePlayerIds().includes(myPlayer.value.id)
);
const opponentHasInitiative = computed(() =>
  client.value.getActivePlayerIds().includes(opponent.value.id)
);

const { height } = useWindowSize();
const boardScale = computed(() => {
  return 1;
  // const scaleX = width.value / config.BOARD_SIZE.x;
  // const scaleY = height.value / config.BOARD_SIZE.y;
  // return Math.min(scaleX, scaleY);
});

const boardMargin = computed(() => {
  // const scaledBoardWidth = config.BOARD_SIZE.x * boardScale.value;
  const scaledBoardHeight = config.BOARD_SIZE.y * boardScale.value;
  return {
    // x: (width.value - scaledBoardWidth) / 2,
    x: 0,
    y: (height.value - scaledBoardHeight) / 2
  };
});
</script>

<template>
  <div class="board" :id="ui.DOMSelectors.board.id">
    <div class="backlight is-mine" :class="{ active: hasInitiative }" />
    <div
      class="backlight is-opponent"
      :class="{ active: opponentHasInitiative }"
    />
    <slot name="battlefield" />

    <div id="card-actions-portal" class="absolute"></div>
    <div class="arrows" id="arrows" />
  </div>
</template>

<style scoped lang="postcss">
.board {
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin-inline: auto;
  transform-style: preserve-3d;
  transform-origin: top left;
  width: 100%;
  height: 100%;
  /* width: var(--board-width);
  height: var(--board-height); */
  background: url(@/assets/backgrounds/battle-background2.png);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  /* transform: scale(v-bind('boardScale'))
    translateX(calc(v-bind('boardMargin.x') * 1px))
    translateY(calc(v-bind('boardMargin.y') * 1px)); */
  --offset-y: calc(v-bind('boardMargin.y') * 1px);
  /* background-position: center calc(var(--offset-y) * -0.5); */
  /* transform: translateY(var(--offset-y)); */
}

@keyframes backlight-pulse {
  from {
    opacity: 0;
  }
  to {
    opacity: 0.75;
  }
}
.backlight {
  position: absolute;
  inset-inline: 0;
  height: 60%;
  pointer-events: none;
  mix-blend-mode: screen;
  opacity: 0;
  transition: opacity 0.8s var(--ease-2);
  animation: backlight-pulse 4s linear alternate infinite;
  &.active {
    opacity: 1;
  }
  &.is-mine {
    bottom: 0;
    background: radial-gradient(
      ellipse 70% 100% at 50% 100%,
      hsl(78 95% 60% / 0.3),
      transparent
    );
  }
  &.is-opponent {
    top: 0;
    background: radial-gradient(
      ellipse 70% 100% at 50% 0%,
      hsl(340 95% 60% / 0.4),
      transparent
    );
  }
}

.arrows {
  transform: translateZ(10px);
}

#arrows {
  position: fixed;
  z-index: 1;
  inset: 0;
  pointer-events: none;
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
}
:global(#arrows > *) {
  grid-column: 1;
  grid-row: 1;
}

#card-actions-portal {
  transform: translateZ(10px);
}
</style>
