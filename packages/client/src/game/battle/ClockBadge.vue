<script setup lang="ts">
import { useTurns } from './useTurns';

/** The last seconds of a move, as big as the text around it. */
const { clock, isHurried } = useTurns();
</script>

<template>
  <b
    v-if="clock && isHurried"
    :key="clock.remaining"
    class="clock outlined"
    role="timer"
  >
    {{ clock.remaining }}
  </b>
</template>

<style scoped lang="postcss">
.clock {
  min-width: 1.7em;
  padding: 0.12em 0.3em;
  text-align: center;
  font-family: 'Lato', sans-serif;
  font-weight: 900;
  line-height: 1;
  color: white;
  background: #c22f2a;
  border-radius: 1em;
  box-shadow: 0 0 0 calc(var(--u) * 1.5) #ffb3a8;
  animation: tick 0.35s var(--ease-out-3);
}
@keyframes tick {
  from {
    scale: 1.45;
  }
}
@media (prefers-reduced-motion: reduce) {
  .clock {
    animation: none;
  }
}
</style>
