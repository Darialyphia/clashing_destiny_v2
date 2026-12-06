<script setup lang="ts">
import {
  useGameClient,
  useGameState,
  useGameUi,
  useMyPlayer,
  useOpponentPlayer
} from '../composables/useGameClient';
import PassButton from './PassButton.vue';

const ui = useGameUi();
const state = useGameState();
const { client } = useGameClient();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();

const pointsToWin = computed(() => state.value.config.VICTORY_POINTS_TO_WIN);
const pointsPerColumn = computed(() =>
  pointsToWin.value > 7 ? pointsToWin.value / 2 : pointsToWin.value
);

const hasInitiative = computed(() =>
  client.value.getActivePlayerIds().includes(myPlayer.value.id)
);
const opponentHasInitiative = computed(() =>
  client.value.getActivePlayerIds().includes(opponent.value.id)
);

// a standing pass: the turn ends if the other player passes too
const hasPassed = (playerId: string) =>
  state.value.turn.passedPlayers?.includes(playerId) ?? false;

const isFinalTurn = computed(
  () => state.value.turn.elapsedTurns + 1 >= state.value.config.MAX_TURNS
);
</script>

<template>
  <div class="score-column">
    <Transition name="fade">
      <div v-if="isFinalTurn" class="final-turn">Final Turn</div>
    </Transition>

    <div
      v-if="ui.displayedElements.victoryPoints"
      class="victory-points"
      :id="ui.DOMSelectors.victoryPoints(opponent.id).id"
    >
      <div
        v-for="point in pointsToWin"
        :key="point"
        class="victory-point"
        :class="{ empty: opponent.victoryPoints < point }"
      />
    </div>

    <div v-if="ui.displayedElements.initiativeIndicator" class="initiative">
      <div
        class="initiative-indicator opponent"
        :class="{ active: opponentHasInitiative }"
      />
      <Transition name="passed">
        <div v-if="hasPassed(opponent.id)" class="passed-tag">Passed</div>
      </Transition>
    </div>

    <PassButton :ends-turn="hasPassed(opponent.id)" />

    <div v-if="ui.displayedElements.initiativeIndicator" class="initiative">
      <div class="initiative-indicator" :class="{ active: hasInitiative }" />
      <Transition name="passed">
        <div v-if="hasPassed(myPlayer.id)" class="passed-tag">Passed</div>
      </Transition>
    </div>

    <div
      v-if="ui.displayedElements.victoryPoints"
      class="victory-points"
      :id="ui.DOMSelectors.victoryPoints(myPlayer.id).id"
    >
      <div
        v-for="point in pointsToWin"
        :key="point"
        class="victory-point"
        :class="{ empty: myPlayer.victoryPoints < point }"
      />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.score-column {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-2);
}

.victory-points {
  display: grid;
  grid-template-columns: repeat(v-bind('pointsPerColumn'), 27px);
  gap: 3px;
  align-items: center;
  justify-content: center;
}
.victory-point {
  width: 27px;
  height: 26px;
  background: url('@/assets/ui/score.png');
  &.empty {
    background: url('@/assets/ui/score-empty.png');
  }
}

.initiative {
  position: relative;
  display: grid;
  place-items: center;
}

.initiative-indicator {
  width: 44px;
  height: 23px;
  background: url('@/assets/ui/initiative-indicator.png');
  background-size: cover;
  margin-block: 10px;
  transition: opacity 0.3s var(--ease-2);
  &.opponent {
    transform: scaleY(-1);
  }
  &:not(.active) {
    opacity: 0;
  }
}

/* a player who passed doesn't have the initiative: the tag takes the place of their arrow */
.passed-tag {
  position: absolute;
  padding: 0 var(--size-2);
  font-size: 13px;
  font-weight: var(--font-weight-7);
  letter-spacing: 0.1ch;
  text-transform: uppercase;
  color: #dec7a6;
  background: hsl(20 40% 8% / 0.85);
  border: solid 1px #985e25;
  border-radius: var(--radius-1);
  pointer-events: none;

  &.passed-enter-active,
  &.passed-leave-active {
    transition:
      opacity 0.2s var(--ease-2),
      scale 0.3s var(--ease-bounce-2);
  }
  &.passed-enter-from,
  &.passed-leave-to {
    opacity: 0;
    scale: 0.5;
  }
}

.final-turn {
  position: absolute;
  bottom: calc(100% + var(--size-1));
  padding: 0 var(--size-2);
  white-space: nowrap;
  font-size: 13px;
  font-weight: var(--font-weight-7);
  letter-spacing: 0.1ch;
  text-transform: uppercase;
  color: #ffb270;
  background: hsl(20 40% 8% / 0.9);
  border: solid 1px #ff7a30;
  border-radius: var(--radius-1);
  animation: final-turn-glow 2s ease-in-out infinite;
  pointer-events: none;
}

@keyframes final-turn-glow {
  50% {
    box-shadow: 0 0 10px #ff7a30;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.4s var(--ease-2);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
