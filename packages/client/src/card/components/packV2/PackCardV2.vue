<script setup lang="ts">
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import type { OpenerCard } from './usePackOpener';
import { rarityCssColor } from './rarityColor';
import { rarityRank } from './packRarity';

const { card, isInteractive, isReducedMotion } = defineProps<{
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

watch(
  () => card.isFlipped,
  isFlipped => {
    if (isFlipped) onPointerLeave();
  }
);

const leakColor = computed(() => rarityCssColor(card.blueprint.rarity));
// the rarer the card, the more light leaks from its edges
const leakStrength = computed(
  () => 0.45 + rarityRank(card.blueprint.rarity) * 0.25
);
</script>

<template>
  <div
    class="pack-card"
    :class="{
      'is-flipped': card.isFlipped,
      'is-hovered': isHovered,
      'is-interactive': isInteractive && !card.isFlipped,
      'is-reduced-motion': isReducedMotion,
      'is-foil': card.isFoil,
      'is-dissolving': isDissolving
    }"
    :data-pack-slot="slotIndex"
    :style="{
      '--leak-color': leakColor,
      '--leak-strength': leakStrength,
      '--tilt-x': `${tilt.x}deg`,
      '--tilt-y': `${tilt.y}deg`,
      '--pointer-x': pointer.x,
      '--pointer-y': pointer.y
    }"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <div class="tilt">
      <div class="flipper">
        <BlueprintCard
          class="face"
          :blueprint="card.blueprint"
          :is-foil="card.isFlipped && card.isFoil"
          :is-tilt-enabled="card.isFlipped"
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
  /* a plain fade: the dissolve effect comes with the reveal ladder */
  transition:
    opacity 0.6s var(--ease-in-2),
    filter 0.6s var(--ease-in-2);
  &.is-dissolving {
    opacity: 0;
    filter: blur(4px) brightness(2);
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
}

.flipper {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transform: rotateY(180deg);
  /* a spring: overshoots a little, then settles */
  transition: transform 0.75s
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
