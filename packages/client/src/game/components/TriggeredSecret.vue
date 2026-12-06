<script setup lang="ts">
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { useFxEvent, useMyPlayer } from '../composables/useGameClient';
import { waitFor } from '@game/shared';
import GameCard from './GameCard.vue';

// how long the card stays fully visible, then how long it takes to fade out
const HOLD_DURATION = 1600;
const LEAVE_DURATION = 300;

const myPlayer = useMyPlayer();
const cardId = ref<string | null>(null);
const isAlly = ref(false);

// the FX queue waits for this handler: the secret's effect only plays once its card is gone
useFxEvent(FX_EVENTS.SECRET_TRIGGERED, async event => {
  isAlly.value = event.card.player === myPlayer.value.id;
  cardId.value = event.card.id;

  await waitFor(HOLD_DURATION);
  cardId.value = null;
  await waitFor(LEAVE_DURATION);
});
</script>

<template>
  <teleport to="#card-portal">
    <div
      id="triggered-secret"
      :class="isAlly ? 'ally' : 'enemy'"
      :style="{ '--leave-duration': `${LEAVE_DURATION}ms` }"
    >
      <Transition>
        <div class="wrapper" v-if="cardId">
          <div class="card">
            <GameCard
              :card-id="cardId"
              :is-interactive="false"
              :pixel-scale="2"
            />
          </div>
        </div>
      </Transition>
    </div>
  </teleport>
</template>

<style scoped lang="postcss">
#triggered-secret {
  --pixel-scale: 2;
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  perspective: 1200px;

  &.ally {
    --fx-color: rgb(240, 220, 86);
  }
  &.enemy {
    --fx-color: rgb(255, 107, 107);
  }
}

.wrapper {
  display: grid;
  justify-items: center;
  gap: var(--size-3);
}

.label {
  font-size: 28px;
  font-weight: var(--font-weight-9);
  color: white;
  text-shadow:
    0 0 8px var(--fx-color),
    0 2px 0 black;
  white-space: nowrap;
}

.card {
  --pixel-scale: 1.5;
  filter: drop-shadow(0 0 16px var(--fx-color));
}

.v-enter-active {
  transition:
    opacity 0.3s var(--ease-2),
    transform 0.4s var(--ease-out-3);
}
.v-leave-active {
  transition:
    opacity var(--leave-duration) var(--ease-2),
    transform var(--leave-duration) var(--ease-2);
}

.v-enter-from {
  opacity: 0;
  transform: scale(0.6) rotateY(180deg);
}

.v-leave-to {
  opacity: 0;
  transform: scale(0.9);
}
</style>
