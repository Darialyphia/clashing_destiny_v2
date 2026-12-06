<script setup lang="ts">
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import {
  useFxEvent,
  useGameState,
  useMyPlayer
} from '../composables/useGameClient';
import { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { waitFor } from '@game/shared';
import GameCard from './GameCard.vue';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';

const card = ref<CardViewModel | null>(null);
const state = useGameState();
const myPlayer = useMyPlayer();
useFxEvent(FX_EVENTS.CARD_BEFORE_PLAY, async event => {
  const playedCard = state.value.entities[event.card.id] as CardViewModel;
  if (playedCard.player.equals(myPlayer.value)) {
    return;
  }

  card.value = playedCard;

  await waitFor(800);
  card.value = null;
});
</script>

<template>
  <teleport to="#card-portal">
    <div id="declared-played-card">
      <Transition>
        <div class="wrapper" v-if="card">
          <GameCard
            :card-id="card.id"
            :interactive="false"
            :auto-scale="false"
            :pixel-scale="2"
            :class="{ flipped: card?.kind === CARD_KINDS.SECRET }"
          />
        </div>
      </Transition>
    </div>
  </teleport>
</template>

<style scoped lang="postcss">
#declared-played-card {
  --pixel-scale: 2;
  position: fixed;
  top: var(--size-10);
  left: 50%;
  transform: translateX(-25%);
  width: calc(var(--pixel-scale) * var(--card-v2-width));
  height: calc(var(--pixel-scale) * var(--card-v2-height));
  pointer-events: none;
}

.wrapper {
  width: calc(var(--pixel-scale) * var(--card-v3-width));
}

:is(.v-enter-active, .v-leave-active) {
  transition:
    opacity 0.3s var(--ease-2),
    transform 0.3s var(--ease-2);
}

:is(.v-enter-from, .v-leave-to) {
  opacity: 0;
}

.v-enter-from {
  transform: translateY(-30px) rotateY(180deg);
}

.v-leave-to {
  transform: translateY(-30px);
}

.wrapper {
  --pixel-scale: 1.5;
}

#declared-played-card .flipped:deep(.card-perspective-wrapper) {
  transform: rotateY(180deg);
}
</style>
