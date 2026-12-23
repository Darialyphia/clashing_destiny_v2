<script setup lang="ts">
/** The beam from a minion to what it is about to act on, see declarationFx.ts */
const { path, color, isCancelled } = defineProps<{
  path: string | null;
  /** its r, g, b channels */
  color: string;
  /** the declared action never happens: the beam loses its color before it fades */
  isCancelled: boolean;
}>();
</script>

<template>
  <Teleport to="#arrows" defer>
    <Transition :name="isCancelled ? 'beam-cancelled' : 'beam'">
      <svg v-if="path" class="beam" :style="{ '--fx-color': `rgb(${color})` }">
        <path class="glow" :d="path" pathLength="100" />
        <path class="flow" :d="path" />
      </svg>
    </Transition>
  </Teleport>
</template>

<style scoped lang="postcss">
@keyframes beam-draw {
  from {
    stroke-dashoffset: 100;
  }
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes beam-flow {
  to {
    stroke-dashoffset: -24;
  }
}
@keyframes beam-appear {
  from {
    opacity: 0;
  }
}

.beam {
  width: 100%;
  height: 100%;
  overflow: visible;

  path {
    fill: none;
    stroke-linecap: round;
  }
  .glow {
    stroke: var(--fx-color);
    stroke-width: 9px;
    stroke-dasharray: 100;
    opacity: 0.55;
    filter: drop-shadow(0 0 6px var(--fx-color));
    animation: beam-draw 0.3s ease-out both;
  }
  .flow {
    stroke: white;
    stroke-width: 4px;
    stroke-dasharray: 10 14;
    animation:
      beam-flow 0.45s linear infinite,
      beam-appear 0.2s 0.2s both;
  }
}
.beam-leave-active,
.beam-cancelled-leave-active {
  transition: opacity 0.35s ease-in;
}
.beam-leave-to,
.beam-cancelled-leave-to {
  opacity: 0;
}
.beam-cancelled-leave-active {
  filter: grayscale(1) brightness(0.7);
}
</style>
