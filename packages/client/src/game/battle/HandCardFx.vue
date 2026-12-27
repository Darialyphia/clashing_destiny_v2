<script setup lang="ts">
/**
 * What is special about a card of the hand right now: it's drawn over the card, at the same `--pixel-scale`.
 * Only opacities and transforms are animated, and never those of the card itself: that would blur it when it's tilted.
 */
const { isFleeting, isEnhanced } = defineProps<{
  isFleeting: boolean;
  isEnhanced: boolean;
}>();

const WISP_COUNT = 9;
// spread over the card by index, so they don't move around when the component renders again
const wisps = Array.from({ length: WISP_COUNT }, (_, index) => ({
  '--at': `${5 + ((index * 41) % 90)}%`,
  '--size': 2 + (index % 3),
  '--sway': index % 2 ? 1 : -1,
  '--delay': `${-((index * 0.77) % 2.8)}s`
}));
</script>

<template>
  <div class="hand-card-fx" aria-hidden="true">
    <Transition name="fx">
      <div v-if="isFleeting" class="fleeting">
        <i class="mist" />
        <i
          v-for="(wisp, index) in wisps"
          :key="index"
          class="wisp"
          :style="wisp"
        />
        <span class="tag">Fleeting</span>
      </div>
    </Transition>
    <Transition name="fx">
      <div v-if="isEnhanced" class="enhanced">
        <i class="frame" />
        <i class="shine" />
        <i class="cost" />
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
/* every size is in pixels of the card's art */
.hand-card-fx {
  --px: calc(1px * var(--pixel-scale));
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.fleeting,
.enhanced,
.mist,
.frame,
.shine {
  position: absolute;
  inset: 0;
  border-radius: calc(5 * var(--px));
}

/* it's about to vanish: its edges are already turning into mist */
.mist {
  background: linear-gradient(
    hsl(265 90% 72% / 0.26),
    hsl(265 90% 70% / 0.12) 40%,
    transparent 60%
  );
  /* only inside: around the card is the glow that says whether it can be played */
  box-shadow: inset 0 0 calc(10 * var(--px)) calc(2 * var(--px))
    hsl(265 95% 78% / 0.9);
  animation: breathe 1.8s ease-in-out infinite alternate;
}
.wisp {
  position: absolute;
  left: var(--at);
  top: calc(34 * var(--px));
  width: calc(var(--size) * var(--px));
  aspect-ratio: 1;
  background: #efe4ff;
  box-shadow: 0 0 calc(4 * var(--px)) calc(1 * var(--px)) #a874ff;
  opacity: 0;
  animation: wisp 2.8s var(--delay) linear infinite;
}
.tag {
  position: absolute;
  top: calc(-5 * var(--px));
  left: 50%;
  translate: -50% 0;
  padding: calc(1 * var(--px)) calc(6 * var(--px));
  font-size: calc(8 * var(--px));
  line-height: 1.3;
  font-weight: 700;
  color: #f3eaff;
  background: #3b2363;
  border: solid calc(1 * var(--px)) #b48cff;
  border-radius: calc(2 * var(--px));
}

/* it's charged with the mana that it needs */
.frame {
  border: solid calc(2 * var(--px)) #ffd35c;
  box-shadow:
    inset 0 0 calc(8 * var(--px)) hsl(38 100% 55% / 0.85),
    0 0 calc(5 * var(--px)) hsl(38 100% 55% / 0.9);
  animation: breathe 1.1s ease-in-out infinite alternate;
}
.shine {
  overflow: hidden;
  &::before {
    content: '';
    position: absolute;
    inset: -20% 0;
    width: 45%;
    background: linear-gradient(
      90deg,
      transparent,
      hsl(45 100% 82% / 0.5),
      transparent
    );
    transform: translateX(-160%) skewX(-18deg);
    animation: shine 3.2s ease-in-out infinite;
  }
}
/* the cost that it has because of it */
.cost {
  position: absolute;
  top: calc(-2 * var(--px));
  left: 0;
  width: calc(29 * var(--px));
  aspect-ratio: 1;
  border-radius: 50%;
  border: solid calc(1.5 * var(--px)) #ffe08a;
  box-shadow: 0 0 calc(5 * var(--px)) #ffab2e;
  animation: ripple 1.6s ease-out infinite;
}

@keyframes breathe {
  from {
    opacity: 0.6;
  }
}
@keyframes wisp {
  20% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(
      calc(var(--sway) * 7 * var(--px)),
      calc(-58 * var(--px))
    );
  }
}
@keyframes shine {
  55%,
  100% {
    transform: translateX(330%) skewX(-18deg);
  }
}
@keyframes ripple {
  from {
    transform: scale(0.85);
  }
  to {
    transform: scale(1.35);
    opacity: 0;
  }
}

.fx-enter-active,
.fx-leave-active {
  transition: opacity 0.25s ease;
}
.fx-enter-from,
.fx-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .hand-card-fx *,
  .hand-card-fx *::before {
    animation: none !important;
  }
  .wisp {
    opacity: 0.8;
  }
}
</style>
