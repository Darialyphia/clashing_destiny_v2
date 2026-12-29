<script setup lang="ts">
import type { BoardCardKeywords } from './useBoardCardKeywords';

const { keywords, layer, phase } = defineProps<{
  keywords: BoardCardKeywords;
  /** behind the card, on its background but behind its sprite, or in front of it */
  layer: 'back' | 'behind-art' | 'front';
  /**
   * where the loops start, from 0 to 1: different for each card, so the ones with the same keyword don't move as one,
   * but the same for every layer of a card, as an effect can be drawn on several of them
   */
  phase: number;
}>();

const EPHEMERAL_WISP_COUNT = 16;
// spread over the card by index, so they don't move around when the component renders again
const wisps = Array.from({ length: EPHEMERAL_WISP_COUNT }, (_, index) => ({
  '--x': `${6 + ((index * 37) % 90)}%`,
  '--y': `${5 + ((index * 53) % 80)}%`,
  '--size': 3 + (index % 3),
  '--sway': index % 2 ? 1 : -1,
  '--delay': `${-((index * 0.41) % 2.4)}s`
}));
</script>

<template>
  <div
    class="keyword-fx"
    :class="layer"
    :style="{ '--phase': phase }"
    aria-hidden="true"
  >
    <template v-if="layer === 'back'">
      <Transition name="keyword">
        <div v-if="keywords.intimidate" class="intimidate" />
      </Transition>
      <Transition name="keyword">
        <div v-if="keywords.vigilant" class="vigilant" />
      </Transition>
      <Transition name="keyword">
        <div v-if="keywords.protector" class="protector" />
      </Transition>
    </template>

    <template v-else-if="layer === 'behind-art'">
      <Transition name="keyword">
        <div v-if="keywords.zeal" class="zeal" />
      </Transition>
      <Transition name="keyword">
        <div v-if="keywords.empowered" class="empowered" />
      </Transition>
      <Transition name="keyword">
        <div v-if="keywords.vulnerable" class="vulnerable" />
      </Transition>
      <Transition name="keyword">
        <div v-if="keywords.stunned > 0" class="stunned" />
      </Transition>
    </template>

    <template v-else>
      <div class="behind-stats">
        <Transition name="keyword">
          <div v-if="keywords.empowered" class="empowered" />
        </Transition>
        <Transition name="keyword">
          <div v-if="keywords.stealth" class="stealth" />
        </Transition>
        <Transition name="keyword">
          <div v-if="keywords.ephemeral" class="ephemeral">
            <span v-for="(wisp, index) in wisps" :key="index" :style="wisp" />
          </div>
        </Transition>
        <Transition name="keyword">
          <div v-if="keywords.rooted" class="rooted" />
        </Transition>
        <Transition name="keyword">
          <div v-if="keywords.burn > 0" class="burn" />
        </Transition>
        <Transition name="keyword">
          <div v-if="keywords.stunned > 0" class="stunned" />
        </Transition>
        <!-- its looping animation never ends, so Vue cannot tell when the pop is over -->
        <Transition name="shield" :duration="350">
          <div v-if="keywords.shield" class="shield" />
        </Transition>
      </div>

      <div class="emblems">
        <Transition name="keyword">
          <div v-if="keywords.intimidate" class="emblem intimidate-eye" />
        </Transition>
        <Transition name="keyword">
          <div v-if="keywords.onDestroyed" class="emblem on-destroyed" />
        </Transition>
      </div>

      <!-- the mana its controller has to pay for it to score -->
      <Transition name="keyword">
        <div v-if="keywords.burn > 0" class="amount burn-amount">
          -{{ keywords.burn }}
        </div>
      </Transition>
      <!-- the mana its controller has to pay to remove the stun, inside the circle of stars -->
      <Transition name="keyword">
        <div v-if="keywords.stunned > 0" class="amount stunned-amount">
          -{{ keywords.stunned }}
        </div>
      </Transition>
    </template>
  </div>
</template>

<style scoped lang="postcss">
/* every size is in pixels of the small card's art */
.keyword-fx {
  --u: calc(1px * var(--pixel-scale));
  position: absolute;
  inset: 0;
  pointer-events: none;

  &.front {
    transform: translateZ(1px);
  }

  * {
    image-rendering: pixelated;
  }
}

.behind-stats {
  --w: calc(97 * var(--u));
  --h: calc(81 * var(--u));
  --stat-w: calc(32 * var(--u));
  --stat-h: calc(20 * var(--u));
  --out: calc(40 * var(--u));
  --edge: calc(1 * var(--u));
  position: absolute;
  inset: 0;
  /* leaves out the three stats, so they can always be read */
  clip-path: polygon(
    evenodd,
    calc(-1 * var(--out)) calc(-1 * var(--out)),
    calc(var(--w) + var(--out)) calc(-1 * var(--out)),
    calc(var(--w) + var(--out)) calc(var(--h) + var(--out)),
    calc(-1 * var(--out)) calc(var(--h) + var(--out)),
    calc(-1 * var(--out)) calc(-1 * var(--out)),
    calc(var(--w) - var(--edge) - var(--stat-w)) 0,
    calc(var(--w) - var(--edge)) 0,
    calc(var(--w) - var(--edge)) var(--stat-h),
    calc(var(--w) - var(--edge) - var(--stat-w)) var(--stat-h),
    calc(var(--w) - var(--edge) - var(--stat-w)) 0,
    calc(-1 * var(--out)) calc(-1 * var(--out)),
    var(--edge) calc(var(--h) - var(--edge) - var(--stat-h)),
    calc(var(--edge) + var(--stat-w))
      calc(var(--h) - var(--edge) - var(--stat-h)),
    calc(var(--edge) + var(--stat-w)) calc(var(--h) - var(--edge)),
    var(--edge) calc(var(--h) - var(--edge)),
    var(--edge) calc(var(--h) - var(--edge) - var(--stat-h)),
    calc(-1 * var(--out)) calc(-1 * var(--out)),
    calc(var(--w) - var(--edge) - var(--stat-w))
      calc(var(--h) - var(--edge) - var(--stat-h)),
    calc(var(--w) - var(--edge)) calc(var(--h) - var(--edge) - var(--stat-h)),
    calc(var(--w) - var(--edge)) calc(var(--h) - var(--edge)),
    calc(var(--w) - var(--edge) - var(--stat-w)) calc(var(--h) - var(--edge)),
    calc(var(--w) - var(--edge) - var(--stat-w))
      calc(var(--h) - var(--edge) - var(--stat-h)),
    calc(-1 * var(--out)) calc(-1 * var(--out))
  );
}

.protector {
  position: absolute;
  left: calc(-7 * var(--u));
  top: calc(-7 * var(--u));
  width: calc(111 * var(--u));
  height: calc(102 * var(--u));
  background: url('@/assets/fx/keywords/protector.png') 0 0 / 100% 100%;
  filter: drop-shadow(0 calc(2 * var(--u)) calc(2 * var(--u)) rgb(0 0 0 / 0.6));
}

/* a dark aura rising from behind the card */
.intimidate {
  position: absolute;
  left: calc(-18 * var(--u));
  top: calc(-24 * var(--u));
  width: calc(133 * var(--u));
  height: calc(117 * var(--u));
  background: url('@/assets/fx/keywords/intimidate.png') 0 0 /
    calc(2128 * var(--u)) 100%;
  animation: intimidate 2s calc(var(--phase) * -2s) steps(16) infinite;
}

@keyframes intimidate {
  to {
    background-position-x: calc(-2128 * var(--u));
  }
}

/* two blades drawn from behind the card, one on each upper corner */
.vigilant {
  position: absolute;
  inset: 0;
  filter: drop-shadow(0 calc(1 * var(--u)) calc(1 * var(--u)) rgb(0 0 0 / 0.6));

  &::before,
  &::after {
    content: '';
    position: absolute;
    left: calc(83 * var(--u));
    top: calc(-27 * var(--u));
    width: calc(30 * var(--u));
    height: calc(44 * var(--u));
    background: url('@/assets/fx/keywords/vigilant.png') 0 0 /
      calc(720 * var(--u)) 100%;
    animation: vigilant 2.4s calc(var(--phase) * -2.4s) steps(24) infinite;
  }
  &::before {
    left: calc(-16 * var(--u));
    transform: scaleX(-1);
  }

  /* this is when it matters: the others cannot strike back while exhausted */
  .is-exhausted & {
    animation: vigilant-ready 0.9s ease-in-out infinite alternate;
  }
}

@keyframes vigilant {
  to {
    background-position-x: calc(-720 * var(--u));
  }
}

@keyframes vigilant-ready {
  from {
    filter: drop-shadow(0 0 calc(1 * var(--u)) #2f8fe6);
  }
  to {
    filter: brightness(1.15) drop-shadow(0 0 calc(4 * var(--u)) #7fdcff);
  }
}

.shield {
  position: absolute;
  inset: calc(-12 * var(--u));
  background: url('@/assets/fx/keywords/shield.png') 0 0 / calc(2904 * var(--u))
    100%;
  animation: shield 1.8s calc(var(--phase) * -1.8s) steps(24) infinite;
}

@keyframes shield {
  to {
    background-position-x: calc(-2904 * var(--u));
  }
}

.stealth {
  position: absolute;
  left: calc(-14 * var(--u));
  top: calc(-12 * var(--u));
  width: calc(125 * var(--u));
  height: calc(103 * var(--u));
  background: url('@/assets/fx/keywords/stealth.png') 0 0 /
    calc(3000 * var(--u)) 100%;
  animation: stealth 2s calc(var(--phase) * -2s) steps(24) infinite;
}

@keyframes stealth {
  to {
    background-position-x: calc(-3000 * var(--u));
  }
}

.rooted {
  position: absolute;
  left: calc(-8 * var(--u));
  top: 0;
  width: calc(113 * var(--u));
  height: calc(93 * var(--u));
  background: url('@/assets/fx/keywords/rooted.png') 0 0 / 100% 100%;
}

/* blood running down from the top of the card behind the minion, and dripping below it */
.vulnerable {
  position: absolute;
  left: calc(-4 * var(--u));
  top: calc(-4 * var(--u));
  width: calc(105 * var(--u));
  height: calc(105 * var(--u));
  background: url('@/assets/fx/keywords/vulnerable.png') 0 0 /
    calc(3360 * var(--u)) 100%;
  animation: vulnerable 2.6s calc(var(--phase) * -2.6s) steps(32) infinite;
}

@keyframes vulnerable {
  to {
    background-position-x: calc(-3360 * var(--u));
  }
}

/* light falling on the minion from above */
.zeal {
  position: absolute;
  left: 0;
  top: 0;
  width: calc(97 * var(--u));
  height: calc(81 * var(--u));
  background: url('@/assets/fx/keywords/zeal.png') 0 0 / calc(2328 * var(--u))
    100%;
  animation: zeal 3s calc(var(--phase) * -3s) steps(24) infinite;
}

@keyframes zeal {
  to {
    background-position-x: calc(-2328 * var(--u));
  }
}

/* a circle of power around the minion's feet: the far half behind its sprite, the near half in front of it */
.empowered {
  position: absolute;
  left: calc(-4 * var(--u));
  top: calc(9 * var(--u));
  width: calc(105 * var(--u));
  height: calc(72 * var(--u));
  background: url('@/assets/fx/keywords/empowered.png') 0 0 /
    calc(2520 * var(--u)) 200%;
  animation: empowered 1.8s calc(var(--phase) * -1.8s) steps(24) infinite;

  .front & {
    background-position-y: 100%;
  }
}

@keyframes empowered {
  to {
    background-position-x: calc(-2520 * var(--u));
  }
}

/* stars circling the minion's head: the far half of the circle behind its sprite, the near half in front of it */
.stunned {
  position: absolute;
  left: calc(-12 * var(--u));
  top: 0;
  width: calc(122 * var(--u));
  height: calc(48 * var(--u));
  background: url('@/assets/fx/keywords/stunned.png') 0 0 /
    calc(2440 * var(--u)) 200%;
  animation: stunned 1.2s calc(var(--phase) * -1.2s) steps(20) infinite;

  .front & {
    background-position-y: 100%;
  }
}

@keyframes stunned {
  to {
    background-position-x: calc(-2440 * var(--u));
  }
}

.burn {
  position: absolute;
  left: 0;
  bottom: 0;
  width: calc(97 * var(--u));
  height: calc(48 * var(--u));
  background: url('@/assets/fx/keywords/burn.png') 0 0 / calc(1552 * var(--u))
    100%;
  animation: burn 1.3s calc(var(--phase) * -1.3s) steps(16) infinite;
}

@keyframes burn {
  to {
    background-position-x: calc(-1552 * var(--u));
  }
}

.amount {
  position: absolute;
  font-family: 'Lato', sans-serif;
  font-size: calc(17 * var(--u));
  line-height: 1;
  font-weight: var(--font-weight-9);
  -webkit-text-stroke: calc(4 * var(--u)) var(--stroke);
  paint-order: stroke fill;
}

.burn-amount {
  --stroke: #5e0631;
  right: calc(5 * var(--u));
  bottom: calc(20 * var(--u));
  color: #ffd08a;
}

.stunned-amount {
  --stroke: #4a2208;
  left: 0;
  right: 0;
  top: calc(16 * var(--u));
  text-align: center;
  color: #ffe45c;
}

.ephemeral {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    hsl(250 80% 60% / 0.1),
    hsl(235 90% 70% / 0.35)
  );
  animation: ephemeral 1.6s ease-in-out infinite alternate;

  > span {
    position: absolute;
    left: var(--x);
    top: var(--y);
    width: calc(var(--size) * var(--u));
    height: calc(var(--size) * var(--u));
    background: #c3ceff;
    box-shadow: 0 0 calc(4 * var(--u)) #6a5cff;
    opacity: 0;
    animation: wisp 2.4s var(--delay) linear infinite;
  }
}

@keyframes ephemeral {
  from {
    box-shadow: 0 0 calc(5 * var(--u)) calc(1 * var(--u)) hsl(250 90% 65% / 0.6);
  }
  to {
    box-shadow: 0 0 calc(12 * var(--u)) calc(4 * var(--u))
      hsl(240 100% 72% / 0.95);
  }
}

@keyframes wisp {
  25% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(
      calc(var(--sway) * 8 * var(--u)),
      calc(-45 * var(--u))
    );
  }
}

.emblems {
  position: absolute;
  top: calc(-6 * var(--u));
  left: calc(-7 * var(--u));
  display: flex;
  flex-direction: column;
  gap: calc(3 * var(--u));
}

.emblem {
  width: calc(24 * var(--u));
  aspect-ratio: 1;
  background-repeat: no-repeat;
  background-position: center;
  background-size: contain;
}

.intimidate-eye {
  width: calc(28 * var(--u));
  aspect-ratio: 17 / 14;
  background-image: url('@/assets/fx/keywords/intimidate-eye.png');
  animation: intimidate-eye 1.4s ease-in-out infinite alternate;
}

@keyframes intimidate-eye {
  from {
    filter: drop-shadow(0 0 calc(1 * var(--u)) black)
      drop-shadow(0 0 calc(1 * var(--u)) #c42240);
  }
  to {
    filter: brightness(1.35) drop-shadow(0 0 calc(1 * var(--u)) black)
      drop-shadow(0 0 calc(5 * var(--u)) #ff3a4a);
  }
}

.on-destroyed {
  background-image: url('@/assets/fx/keywords/on-destroyed.png');
  animation: on-destroyed 1.8s ease-in-out infinite alternate;
}

@keyframes on-destroyed {
  from {
    filter: drop-shadow(0 0 calc(1 * var(--u)) black)
      drop-shadow(0 0 calc(1 * var(--u)) #3fd08a);
  }
  to {
    filter: drop-shadow(0 0 calc(1 * var(--u)) black)
      drop-shadow(0 0 calc(5 * var(--u)) #7dffbe);
  }
}

.keyword-enter-active,
.keyword-leave-active {
  transition: opacity 0.4s var(--ease-2);
}
.keyword-enter-from,
.keyword-leave-to {
  opacity: 0;
}

.shield-enter-active {
  animation:
    shield 1.8s calc(var(--phase) * -1.8s) steps(24) infinite,
    shield-pop 0.35s var(--ease-out-3) reverse;
}
.shield-leave-active {
  animation:
    shield 1.8s calc(var(--phase) * -1.8s) steps(24) infinite,
    shield-pop 0.35s var(--ease-out-3) forwards;
}

@keyframes shield-pop {
  to {
    opacity: 0;
    transform: scale(1.35);
    filter: brightness(2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .keyword-fx *,
  .keyword-fx *::before,
  .keyword-fx *::after {
    animation: none !important;
  }
  .ephemeral > span {
    opacity: 0.8;
  }
}
</style>
