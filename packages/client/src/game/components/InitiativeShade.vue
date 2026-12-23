<script setup lang="ts">
import {
  useGameClient,
  useMyPlayer,
  useOpponentPlayer
} from '../composables/useGameClient';

/**
 * Darkens the side of the player who can't act, on top of its backlit counterpart (see GameBoard.vue).
 * It goes in the board, before the cards: it covers the board's image and the background behind it, not the cards.
 */
const { client } = useGameClient();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();

// when both players act at once, like when they replace cards, neither side is darkened
const isWaiting = (playerId: string) => {
  const activePlayerIds = client.value.getActivePlayerIds();
  return activePlayerIds.length > 0 && !activePlayerIds.includes(playerId);
};
</script>

<template>
  <div
    class="initiative-shade is-opponent"
    :class="{ active: isWaiting(opponent.id) }"
    aria-hidden="true"
  />
  <div
    class="initiative-shade is-mine"
    :class="{ active: isWaiting(myPlayer.id) }"
    aria-hidden="true"
  />
</template>

<style scoped lang="postcss">
/* from the middle of the board to past the edges of the screen, even when the board is scaled down or tilted */
.initiative-shade {
  position: absolute;
  left: 50%;
  width: 300vw;
  height: 200vh;
  translate: -50% 0;
  pointer-events: none;
  background: hsl(230 45% 5%);
  opacity: 0;
  transition: opacity 0.5s var(--ease-2);

  &.active {
    opacity: 0.3;
  }
  &.is-opponent {
    bottom: 50%;
  }
  &.is-mine {
    top: 50%;
  }
}
</style>
