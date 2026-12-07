<script setup lang="ts">
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { REROLL_DISSOLVE_DURATION, type OpenerCard } from './usePackOpener';
import { rarityCssColor } from './rarityColor';
import { rarityRank } from './packRarity';
import { isRarityUpgrade, revealRarity } from './revealLadder';

const { card, isInteractive, isReducedMotion, isDissolving } = defineProps<{
  card: OpenerCard;
  slotIndex: number;
  /** whether the face-down card reacts to hover */
  isInteractive: boolean;
  isReducedMotion: boolean;
  /** the card fades away while its reroll waits on the server */
  isDissolving?: boolean;
}>();

const tilt = ref({ x: 0, y: 0 });
// the cursor over the card, from -0.5 to 0.5 on each axis
const pointer = ref({ x: 0, y: 0 });
const isHovered = ref(false);

const onPointerMove = (event: PointerEvent) => {
  if (!isInteractive || card.isFlipped || event.pointerType !== 'mouse') return;
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - 0.5;
  const y = (event.clientY - rect.top) / rect.height - 0.5;
  // lean towards the cursor
  tilt.value = { x: y * 22, y: -x * 22 };
  pointer.value = { x, y };
  isHovered.value = true;
};

const onPointerLeave = () => {
  tilt.value = { x: 0, y: 0 };
  pointer.value = { x: 0, y: 0 };
  isHovered.value = false;
};

// --- the reveal ladder: one-shot effects each time the card flips ------------------

const rarity = computed(() => revealRarity(card.blueprint.rarity));
const isUpgrade = computed(() =>
  isRarityUpgrade(card.rerolledFrom, card.blueprint.rarity)
);
/** Counts the flips, so the one-shot effects mount again for a replayed reveal. */
const revealCount = ref(0);

watch(
  () => card.isFlipped,
  isFlipped => {
    if (!isFlipped) return;
    onPointerLeave();
    revealCount.value++;
  }
);

/** The sparkles of a foil's trail: where each starts along the card and where it drifts. */
const SPARKLES = Array.from({ length: 14 }, (_, i) => ({
  '--sparkle-y': `${8 + ((i * 53) % 84)}%`,
  '--sparkle-drift': `${(i % 2 ? 1 : -1) * (30 + ((i * 29) % 50))}px`,
  '--sparkle-delay': `${120 + i * 28}ms`,
  '--sparkle-size': `${6 + ((i * 7) % 8)}px`
}));

// --- the reroll's dissolve: noise eats the card from its thinnest parts --------------

const dissolveId = `pack-card-dissolve-${useId()}`;
const dissolve = ref(0);
let dissolveFrame = 0;
watch(
  () => isDissolving,
  isDissolving => {
    cancelAnimationFrame(dissolveFrame);
    if (!isDissolving || isReducedMotion) {
      dissolve.value = 0;
      return;
    }
    const startedAt = performance.now();
    const step = (now: number) => {
      dissolve.value = Math.min(
        1,
        (now - startedAt) / REROLL_DISSOLVE_DURATION
      );
      if (dissolve.value < 1) dissolveFrame = requestAnimationFrame(step);
    };
    dissolveFrame = requestAnimationFrame(step);
  }
);
onBeforeUnmount(() => cancelAnimationFrame(dissolveFrame));
// the noise sits around 0.25 to 0.75: sweep the threshold just past both ends
const dissolveThreshold = computed(() => 0.15 + dissolve.value * 0.75);
const DISSOLVE_SHARPNESS = 14;

const leakColor = computed(() => rarityCssColor(card.blueprint.rarity));
// the rarer the card, the more light leaks from its edges
const leakStrength = computed(
  () => 0.45 + rarityRank(card.blueprint.rarity) * 0.25
);
</script>

<template>
  <div
    class="pack-card"
    :class="[
      `rarity-${rarity}`,
      {
        'is-flipped': card.isFlipped,
        'is-anticipating': card.isAnticipating,
        'is-hovered': isHovered,
        'is-interactive': isInteractive && !card.isFlipped,
        'is-reduced-motion': isReducedMotion,
        'is-foil': card.isFoil,
        'is-dissolving': isDissolving,
        'is-materializing': !!card.rerolledFrom
      }
    ]"
    :data-pack-slot="slotIndex"
    :style="{
      '--leak-color': leakColor,
      '--leak-strength': leakStrength,
      '--tilt-x': `${tilt.x}deg`,
      '--tilt-y': `${tilt.y}deg`,
      '--pointer-x': pointer.x,
      '--pointer-y': pointer.y,
      filter:
        isDissolving && !isReducedMotion ? `url(#${dissolveId})` : undefined
    }"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <!-- the held glow of a rare-or-better card, behind it -->
    <div v-if="card.isFlipped && rarity !== 'common'" class="aura" />

    <!-- one-shot effects behind the card -->
    <div
      v-if="revealCount && !isReducedMotion"
      :key="`behind-${revealCount}`"
      class="reveal-fx is-behind"
    >
      <div v-if="rarity === 'legendary'" class="god-rays" />
      <div v-if="rarity === 'legendary'" class="god-rays is-counter" />
      <div v-if="card.isFoil" class="refraction" />
    </div>

    <div class="lift">
      <div class="tilt">
        <div class="flipper">
          <BlueprintCard
            class="face"
            :blueprint="card.blueprint"
            :is-foil="card.isFlipped && card.isFoil"
            :is-tilt-enabled="card.isFlipped"
          />
          <!-- a light sweep across the face as it turns towards the player -->
          <div
            v-if="revealCount && !isReducedMotion"
            :key="`sweep-${revealCount}`"
            class="sweep"
          />
          <div class="back-overlay">
            <div class="leak" />
            <template v-if="card.isFoil">
              <div class="foil foil-holo" />
              <div class="foil foil-glitter" />
              <div class="foil foil-glint" />
            </template>
          </div>
        </div>
      </div>
    </div>

    <!-- one-shot effects in front of the card -->
    <div
      v-if="revealCount && !isReducedMotion"
      :key="`front-${revealCount}`"
      class="reveal-fx is-front"
    >
      <div class="burst" />
      <template v-if="rarity !== 'common'">
        <div class="shockwave" />
        <div v-if="rarity !== 'rare'" class="shockwave is-second" />
      </template>
      <template v-if="card.isFoil">
        <div
          v-for="(sparkle, index) in SPARKLES"
          :key="index"
          class="sparkle"
          :style="sparkle"
        />
      </template>
      <div v-if="isUpgrade" class="upgrade-ring" />
    </div>

    <p
      v-if="revealCount && isUpgrade"
      :key="`upgrade-${revealCount}`"
      class="upgrade-label"
    >
      Rarity up!
    </p>

    <svg class="dissolve-filter" aria-hidden="true">
      <filter :id="dissolveId" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.035"
          numOctaves="3"
          seed="4"
          result="noise"
        />
        <!-- the noise's red channel becomes the alpha the threshold cuts -->
        <feColorMatrix
          in="noise"
          type="matrix"
          values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"
          result="field"
        />
        <feComponentTransfer in="field" result="kept">
          <feFuncA
            type="linear"
            :slope="DISSOLVE_SHARPNESS"
            :intercept="-DISSOLVE_SHARPNESS * dissolveThreshold"
          />
        </feComponentTransfer>
        <feComponentTransfer in="field" result="edge">
          <feFuncA
            type="linear"
            :slope="DISSOLVE_SHARPNESS"
            :intercept="-DISSOLVE_SHARPNESS * (dissolveThreshold - 0.07)"
          />
        </feComponentTransfer>
        <feComposite
          in="SourceGraphic"
          in2="kept"
          operator="in"
          result="card"
        />
        <!-- a burning rim where the card is about to vanish -->
        <feFlood flood-color="#ffd27a" result="ember" />
        <feComposite in="ember" in2="edge" operator="in" result="glow" />
        <feComposite in="glow" in2="kept" operator="out" result="rim" />
        <feComposite
          in="rim"
          in2="SourceAlpha"
          operator="in"
          result="burning"
        />
        <feMerge>
          <feMergeNode in="card" />
          <feMergeNode in="burning" />
        </feMerge>
      </filter>
    </svg>
  </div>
</template>

<style scoped lang="postcss">
.pack-card {
  --pixel-scale: 2;
  width: calc(var(--card-v3-width) * var(--pixel-scale));
  height: calc(var(--card-v3-height) * var(--pixel-scale));
  transform-style: preserve-3d;
  touch-action: none;
  user-select: none;
  &.is-interactive {
    cursor: pointer;
  }
  --flip-duration: 0.75s;
  &.rarity-epic {
    --flip-duration: 0.95s;
  }
  /* time slows for a legendary */
  &.rarity-legendary {
    --flip-duration: 1.5s;
  }
  &.is-reduced-motion {
    /* no dissolve: the card fades away */
    transition: opacity 0.6s var(--ease-in-2);
    &.is-dissolving {
      opacity: 0;
    }
  }
  /* the dissolve holds the card gone while the server answers */
  &.is-dissolving:not(.is-reduced-motion) {
    transition: opacity 0s 0.6s;
    opacity: 0;
  }
  /* a rerolled card comes back out of light */
  &.is-materializing {
    animation: materialize 0.7s var(--ease-out-3);
    &.is-reduced-motion {
      animation-name: fade-in;
    }
  }
}

@keyframes materialize {
  from {
    opacity: 0;
    filter: brightness(4) blur(6px);
    scale: 0.85;
  }
  60% {
    opacity: 1;
  }
  to {
    filter: brightness(1) blur(0);
    scale: 1;
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

.dissolve-filter {
  position: absolute;
  width: 0;
  height: 0;
}

/*
 * The beat before an epic or legendary flip: the card trembles.
 * A legendary also rises towards the camera, and flips on its way back down.
 */
.lift {
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform 1.4s var(--ease-in-out-3);
  .is-anticipating.rarity-legendary & {
    transform: translateY(-6%) translateZ(220px);
    transition: transform 1.2s var(--ease-out-3);
  }
  .is-reduced-motion & {
    transform: none;
  }
}

@keyframes tremble {
  0%,
  100% {
    translate: 0 0;
    rotate: 0deg;
  }
  20% {
    translate: calc(var(--tremble) * -1) calc(var(--tremble) * 0.5);
    rotate: -0.6deg;
  }
  40% {
    translate: var(--tremble) calc(var(--tremble) * -0.5);
    rotate: 0.5deg;
  }
  60% {
    translate: calc(var(--tremble) * -0.6) calc(var(--tremble) * -0.4);
    rotate: 0.4deg;
  }
  80% {
    translate: calc(var(--tremble) * 0.7) calc(var(--tremble) * 0.3);
    rotate: -0.3deg;
  }
}

.tilt {
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transform: rotateX(var(--tilt-x)) rotateY(var(--tilt-y));
  transition: transform 0.25s var(--ease-out-2);
  .is-hovered & {
    transition-duration: 0.08s;
  }
  .is-anticipating & {
    --tremble: 3px;
    animation: tremble 0.09s linear infinite;
  }
  .is-anticipating.rarity-legendary & {
    --tremble: 2px;
    animation-duration: 0.07s;
  }
  .is-reduced-motion & {
    animation: none;
  }
}

.flipper {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transform: rotateY(180deg);
  /* a spring: overshoots a little, then settles */
  transition: transform var(--flip-duration)
    linear(
      0,
      0.2 4%,
      0.6 10%,
      0.95 17%,
      1.12 24%,
      1.16 29%,
      1.12 36%,
      1.02 48%,
      0.98 58%,
      1 72%,
      1
    );
  .is-flipped & {
    transform: rotateY(0deg);
  }
  .is-reduced-motion & {
    transform: none;
    transition: none;
  }
}

.face {
  position: absolute;
  inset: 0;
}

.back-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform: rotateY(180deg) translateZ(1px);
  backface-visibility: hidden;
  /*
   * The transform isolates this layer: its blend modes only see what is
   * inside it, not the card's own back. So it draws the back again, for the
   * leak and the foil to blend with.
   */
  background: url('@/assets/ui/card/v3/card-back.png') center / cover;
  .is-reduced-motion & {
    /* no flip: the back fades away over the face */
    transform: none;
    transition: opacity 0.5s;
  }
  .is-reduced-motion.is-flipped & {
    opacity: 0;
  }
}

/* the light sweep across the face, as it turns towards the player */
@keyframes sweep {
  from {
    background-position: 130% 0;
    opacity: 1;
  }
  to {
    background-position: -30% 0;
    opacity: 1;
  }
}

.sweep {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform: translateZ(1px);
  backface-visibility: hidden;
  mask: url('@/assets/ui/card/v3/card-back.png') center / cover;
  background: linear-gradient(
      105deg,
      transparent 35%,
      hsl(0 0% 100% / 0.15) 44%,
      hsl(0 0% 100% / 0.85) 50%,
      hsl(0 0% 100% / 0.15) 56%,
      transparent 65%
    )
    130% 0 / 300% 100% no-repeat;
  mix-blend-mode: overlay;
  opacity: 0;
  animation: sweep calc(var(--flip-duration) * 0.8) var(--ease-out-2)
    calc(var(--flip-duration) * 0.25) both;
}

/* --- the reveal ladder's one-shot effects -------------------------------------------- */

.reveal-fx {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform-style: preserve-3d;
  &.is-behind {
    transform: translateZ(-2px);
  }
  &.is-front {
    transform: translateZ(3px);
  }
  > * {
    position: absolute;
    pointer-events: none;
  }
}

/* every flip: a crisp white burst */
@keyframes burst {
  from {
    opacity: 0.95;
    scale: 0.4;
  }
  to {
    opacity: 0;
    scale: 1.5;
  }
}

.burst {
  inset: -15%;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    white,
    hsl(from var(--leak-color) h s 90% / 0.6) 45%,
    transparent
  );
  mix-blend-mode: screen;
  animation: burst 0.45s var(--ease-out-3) calc(var(--flip-duration) * 0.2) both;
  .rarity-common & {
    background: radial-gradient(
      closest-side,
      white,
      hsl(0 0% 100% / 0.4) 40%,
      transparent
    );
  }
}

/* rare and up: a shockwave ring in the rarity's color */
@keyframes shockwave {
  from {
    opacity: 1;
    scale: 0.5;
    border-width: 18px;
  }
  to {
    opacity: 0;
    scale: 2.6;
    border-width: 1px;
  }
}

.shockwave {
  left: 50%;
  top: 50%;
  width: 70%;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  border: solid 18px var(--leak-color);
  box-shadow:
    0 0 24px var(--leak-color),
    inset 0 0 24px var(--leak-color);
  mix-blend-mode: screen;
  animation: shockwave 0.7s var(--ease-out-3) calc(var(--flip-duration) * 0.3)
    both;
  &.is-second {
    animation-delay: calc(var(--flip-duration) * 0.3 + 0.15s);
    animation-duration: 0.9s;
  }
  .rarity-legendary & {
    animation-duration: 1.1s;
  }
}

/* rare and up: a glow aura held behind the card */
@keyframes aura-in {
  from {
    opacity: 0;
    scale: 1.3;
  }
}

@keyframes aura-pulse {
  from,
  to {
    opacity: 0.75;
  }
  50% {
    opacity: 1;
  }
}

.aura {
  position: absolute;
  inset: 3%;
  border-radius: 8%;
  pointer-events: none;
  transform: translateZ(-3px);
  box-shadow:
    0 0 18px 2px var(--leak-color),
    0 0 50px 8px hsl(from var(--leak-color) h s l / 0.5);
  animation: aura-in 0.8s var(--ease-out-3) calc(var(--flip-duration) * 0.4)
    both;
  .rarity-epic & {
    box-shadow:
      0 0 22px 4px var(--leak-color),
      0 0 70px 14px hsl(from var(--leak-color) h s l / 0.55);
  }
  /* a legendary's aura lingers and breathes */
  .rarity-legendary & {
    box-shadow:
      0 0 26px 6px var(--leak-color),
      0 0 90px 24px hsl(from var(--leak-color) h s l / 0.6),
      0 0 160px 40px hsl(from var(--leak-color) h s l / 0.25);
    animation:
      aura-in 1s var(--ease-out-3) calc(var(--flip-duration) * 0.4) both,
      aura-pulse 2.6s ease-in-out 2s infinite;
  }
  .is-reduced-motion & {
    animation: none;
  }
}

/* legendary: god-rays fanning out behind the card */
@keyframes god-rays {
  from {
    opacity: 0;
    scale: 0.4;
    rotate: 0deg;
  }
  15% {
    opacity: 1;
  }
  to {
    opacity: 0;
    scale: 1.25;
    rotate: 40deg;
  }
}

.god-rays {
  left: 50%;
  top: 50%;
  width: 300%;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: repeating-conic-gradient(
    from 0deg,
    hsl(from var(--leak-color) h s 70% / 0.55) 0deg 3deg,
    transparent 3deg 14deg
  );
  mask: radial-gradient(closest-side, black 10%, transparent);
  mix-blend-mode: screen;
  animation: god-rays 3s var(--ease-out-2) calc(var(--flip-duration) * 0.3) both;
  &.is-counter {
    width: 220%;
    background: repeating-conic-gradient(
      from 7deg,
      hsl(45 100% 90% / 0.45) 0deg 2deg,
      transparent 2deg 19deg
    );
    animation-direction: normal;
    animation-name: god-rays-counter;
  }
}

@keyframes god-rays-counter {
  from {
    opacity: 0;
    scale: 0.5;
    rotate: 0deg;
  }
  15% {
    opacity: 1;
  }
  to {
    opacity: 0;
    scale: 1.2;
    rotate: -30deg;
  }
}

/* foil: a rainbow refraction burst */
@keyframes refraction {
  from {
    opacity: 1;
    scale: 0.6;
    rotate: 0deg;
  }
  to {
    opacity: 0;
    scale: 2.1;
    rotate: 90deg;
  }
}

.refraction {
  left: 50%;
  top: 50%;
  width: 120%;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: conic-gradient(
    hsl(0 100% 65%),
    hsl(45 100% 62%),
    hsl(110 90% 60%),
    hsl(180 100% 62%),
    hsl(220 100% 66%),
    hsl(285 100% 68%),
    hsl(0 100% 65%)
  );
  mask: radial-gradient(closest-side, transparent 55%, black 70%, transparent);
  mix-blend-mode: screen;
  animation: refraction 0.9s var(--ease-out-3) calc(var(--flip-duration) * 0.35)
    both;
}

/* foil: a trail of sparkles left by the turning edge */
@keyframes sparkle {
  from {
    opacity: 0;
    translate: -50% -50%;
    scale: 0.3;
    rotate: 0deg;
  }
  25% {
    opacity: 1;
    scale: 1;
  }
  to {
    opacity: 0;
    translate: calc(-50% + var(--sparkle-drift)) calc(-50% - 30px);
    scale: 0.2;
    rotate: 180deg;
  }
}

.sparkle {
  left: 50%;
  top: var(--sparkle-y);
  width: var(--sparkle-size);
  aspect-ratio: 1;
  background: white;
  clip-path: polygon(
    50% 0,
    60% 40%,
    100% 50%,
    60% 60%,
    50% 100%,
    40% 60%,
    0 50%,
    40% 40%
  );
  filter: drop-shadow(0 0 4px hsl(200 100% 80%));
  animation: sparkle 0.9s var(--ease-out-2) var(--sparkle-delay) both;
  &:nth-child(3n) {
    background: hsl(300 100% 85%);
  }
  &:nth-child(3n + 1) {
    background: hsl(60 100% 85%);
  }
}

/* a rarity upgrade from a reroll: an extra ring, and a word */
@keyframes upgrade-ring {
  from {
    opacity: 0;
    scale: 0.9;
  }
  20% {
    opacity: 1;
  }
  to {
    opacity: 0;
    scale: 1.35;
  }
}

.upgrade-ring {
  inset: -4%;
  border-radius: 8%;
  border: solid 3px var(--leak-color);
  box-shadow:
    0 0 30px var(--leak-color),
    inset 0 0 30px var(--leak-color);
  animation: upgrade-ring 0.6s var(--ease-out-2)
    calc(var(--flip-duration) * 0.5) 3 both;
}

@keyframes upgrade-label {
  from {
    opacity: 0;
    translate: -50% 20px;
    scale: 0.6;
  }
  15% {
    opacity: 1;
    translate: -50% 0;
    scale: 1.15;
  }
  25%,
  80% {
    opacity: 1;
    scale: 1;
    translate: -50% 0;
  }
  to {
    opacity: 0;
    translate: -50% -20px;
  }
}

.upgrade-label {
  position: absolute;
  left: 50%;
  top: -8%;
  translate: -50% 0;
  transform: translateZ(6px);
  font-size: var(--font-size-5);
  font-weight: var(--font-weight-8);
  color: white;
  white-space: nowrap;
  pointer-events: none;
  text-shadow:
    0 0 8px var(--leak-color),
    0 0 20px var(--leak-color),
    0 2px 0 black;
  animation: upgrade-label 2.2s var(--ease-out-2)
    calc(var(--flip-duration) * 0.5) both;
  .is-reduced-motion & {
    animation-name: fade-in-out;
    animation-delay: 0s;
  }
}

@keyframes fade-in-out {
  from,
  to {
    opacity: 0;
  }
  15%,
  80% {
    opacity: 1;
  }
}

@keyframes leak-pulse {
  from,
  to {
    opacity: calc(var(--leak-strength) * 0.75);
  }
  50% {
    opacity: var(--leak-strength);
  }
}

.leak {
  position: absolute;
  inset: 2%;
  border-radius: 6%;
  box-shadow:
    0 0 12px 2px var(--leak-color),
    0 0 40px 6px hsl(from var(--leak-color) h s l / 0.55),
    inset 0 0 26px 4px hsl(from var(--leak-color) h s l / 0.7);
  mix-blend-mode: screen;
  animation: leak-pulse 2.4s ease-in-out infinite;
  transition: filter 0.2s;
  .is-hovered & {
    filter: brightness(1.8) saturate(1.3);
  }
  .is-reduced-motion & {
    animation: none;
    opacity: var(--leak-strength);
  }
}

/*
 * The foil back is three layers, each masked to the card back:
 * - holo: a faint iridescent tint over the mid-tones and the gold.
 *   It drifts slowly, and follows the cursor while the card is hovered.
 * - glitter: sparse sparkles that twinkle.
 * - glint: a narrow white highlight that sweeps across now and then.
 * Every moving background is one unrepeated tile larger than the card: a
 * repeating tile would show hard seams where its edges meet.
 */
@property --foil-drift {
  syntax: '<percentage>';
  inherits: false;
  initial-value: 0%;
}

@property --foil-sweep {
  syntax: '<percentage>';
  inherits: false;
  initial-value: 100%;
}

@keyframes foil-drift {
  from,
  to {
    --foil-drift: 20%;
  }
  50% {
    --foil-drift: 80%;
  }
}

@keyframes foil-sweep {
  from {
    --foil-sweep: 100%;
  }
  35%,
  to {
    --foil-sweep: 0%;
  }
}

@keyframes foil-twinkle {
  from,
  to {
    opacity: 0.12;
  }
  50% {
    opacity: 0.35;
  }
}

.foil {
  position: absolute;
  inset: 0;
  mask: url('@/assets/ui/card/v3/card-back.png') center / cover;
  .is-reduced-motion & {
    animation: none;
  }
}

.foil-holo {
  /* clamped: past 0% or 100% the tile would leave an edge of the card bare */
  --holo-x: clamp(0%, var(--foil-drift) + var(--pointer-x) * 60%, 100%);
  --holo-y: clamp(0%, var(--foil-drift) + var(--pointer-y) * 60%, 100%);
  /*
   * several narrow bands so a card always shows a few hues at once;
   * overlay tints the mid-tones and the gold without lifting the dark field
   */
  background: linear-gradient(
      115deg,
      hsl(330 90% 65%),
      hsl(45 95% 62%),
      hsl(150 80% 58%),
      hsl(195 90% 62%),
      hsl(265 85% 68%),
      hsl(330 90% 65%),
      hsl(45 95% 62%),
      hsl(150 80% 58%),
      hsl(195 90% 62%),
      hsl(265 85% 68%),
      hsl(330 90% 65%),
      hsl(45 95% 62%),
      hsl(150 80% 58%),
      hsl(195 90% 62%),
      hsl(265 85% 68%),
      hsl(330 90% 65%)
    )
    var(--holo-x) var(--holo-y) / 300% 300% no-repeat;
  mix-blend-mode: overlay;
  opacity: 0.35;
  animation: foil-drift 14s ease-in-out infinite;
  transition: opacity 0.3s;
  .is-hovered & {
    opacity: 0.55;
  }
  .is-reduced-motion & {
    --foil-drift: 50%;
  }
}

.foil-glitter {
  /* the contrast keeps only the brightest specks of the texture */
  background: url('@/assets/fx/glitter.png') center / 280px;
  mix-blend-mode: screen;
  filter: brightness(0.55) contrast(6);
  opacity: 0.35;
  animation: foil-twinkle 5s ease-in-out infinite;
  .is-reduced-motion & {
    opacity: 0.3;
  }
}

.foil-glint {
  background: linear-gradient(
      115deg,
      transparent 42%,
      hsl(45 100% 96% / 0.15) 46%,
      hsl(0 0% 100% / 0.55) 50%,
      hsl(45 100% 96% / 0.15) 54%,
      transparent 58%
    )
    var(--foil-sweep) var(--foil-sweep) / 300% 300% no-repeat;
  mix-blend-mode: overlay;
  animation: foil-sweep 5s cubic-bezier(0.45, 0, 0.25, 1) infinite 1s;
  .is-reduced-motion & {
    display: none;
  }
}
</style>
