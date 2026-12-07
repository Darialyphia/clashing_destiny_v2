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
const isHovered = ref(false);

const onPointerMove = (event: PointerEvent) => {
  if (!isInteractive || card.isFlipped || event.pointerType !== 'mouse') return;
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - 0.5;
  const y = (event.clientY - rect.top) / rect.height - 0.5;
  // lean towards the cursor
  tilt.value = { x: y * 22, y: -x * 22 };
  isHovered.value = true;
};

const onPointerLeave = () => {
  tilt.value = { x: 0, y: 0 };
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
      '--tilt-y': `${tilt.y}deg`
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
          <div v-if="card.isFoil" class="foil-shimmer" />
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
  .is-reduced-motion & {
    /* no flip: the back fades away over the face */
    transform: none;
    background: url('@/assets/ui/card/v3/card-back.png') center / cover;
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

@keyframes foil-shimmer {
  from {
    background-position: 0% 0%;
  }
  to {
    background-position: 200% 200%;
  }
}

.foil-shimmer {
  position: absolute;
  inset: 0;
  mask: url('@/assets/ui/card/v3/card-back.png') center / cover;
  background: linear-gradient(
    125deg,
    transparent 20%,
    hsl(0 100% 70% / 0.55) 30%,
    hsl(60 100% 70% / 0.55) 37%,
    hsl(140 100% 70% / 0.55) 44%,
    hsl(200 100% 70% / 0.55) 51%,
    hsl(280 100% 70% / 0.55) 58%,
    transparent 68%
  );
  background-size: 200% 200%;
  mix-blend-mode: color-dodge;
  animation: foil-shimmer 3s linear infinite;
  .is-reduced-motion & {
    animation: none;
    background-position: 50% 50%;
  }
}
</style>
