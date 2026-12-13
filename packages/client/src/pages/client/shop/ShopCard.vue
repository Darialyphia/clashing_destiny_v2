<script setup lang="ts">
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import ShopStage from './ShopStage.vue';

/** The frame every shop item is shown in: ribbons, a lit stage for its art, its text and its price. */
const {
  accent,
  featured = false,
  dimmed = false,
  busy = false,
  seed = 1,
  index = 0
} = defineProps<{
  accent: string;
  featured?: boolean;
  // already bought: still opens, to look at it again
  dimmed?: boolean;
  busy?: boolean;
  seed?: number;
  // position in the grid, to stagger the entrance
  index?: number;
}>();

const emit = defineEmits<{ select: [] }>();

const hoverSound = useSoundEffect('card-hover', { volume: 0.4, throttle: 60 });
const selectSound = useSoundEffect('select');

const select = () => {
  selectSound.value?.play();
  emit('select');
};
</script>

<template>
  <button
    type="button"
    class="shop-card"
    :class="{ featured, dimmed }"
    :style="{ '--accent': accent, '--index': index }"
    :aria-busy="busy"
    @mouseenter="hoverSound?.play()"
    @click="select"
  >
    <span class="ribbons">
      <slot name="ribbons" />
    </span>

    <ShopStage
      class="card-stage"
      :accent="accent"
      :intense="featured"
      :seed="seed"
      :sparkles="featured ? 9 : 6"
    >
      <div class="art">
        <slot name="art" />
      </div>
    </ShopStage>

    <div class="card-body">
      <slot />
    </div>

    <div class="card-footer">
      <slot name="footer" />
    </div>

    <span class="shine" aria-hidden="true"><span /></span>
  </button>
</template>

<style scoped lang="postcss">
.shop-card {
  --pixel-scale: 1;
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 14px;
  border-image-source: url('@/assets/shop/offer-frame.png');
  border-image-slice: 10 fill;
  border-image-width: 20px;
  image-rendering: pixelated;
  color: var(--text-1);
  text-align: center;
  filter: drop-shadow(0 10px 18px #000a);
  transition:
    translate 0.25s var(--ease-out-3),
    filter 0.25s var(--ease-2);
  animation: card-enter 0.5s var(--ease-out-3) backwards;
  animation-delay: calc(var(--index) * 70ms);

  &.featured {
    border-image-source: url('@/assets/shop/offer-frame-featured.png');
    filter: drop-shadow(0 10px 18px #000a)
      drop-shadow(0 0 14px color-mix(in srgb, var(--accent) 45%, transparent));
  }

  &:hover,
  &:focus-visible {
    translate: 0 -8px;
    filter: drop-shadow(0 18px 22px #000c)
      drop-shadow(0 0 16px color-mix(in srgb, var(--accent) 70%, transparent));

    .art {
      scale: 1.07;
    }
    :deep(.rays) {
      opacity: 1;
      scale: 1.2;
    }
    .shine > span {
      translate: 120% 0;
      transition: translate 0.9s var(--ease-out-3);
    }
  }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 4px;
  }

  &[aria-busy='true'] {
    cursor: wait;
  }
}

.ribbons {
  position: absolute;
  z-index: 3;
  top: 22px;
  left: -8px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--size-1);
  pointer-events: none;
  &:empty {
    display: none;
  }
}

.card-stage {
  height: 240px;
  border-radius: 2px;
  box-shadow:
    inset 0 0 0 2px #0008,
    inset 0 -30px 40px -20px #0009;
}

.art {
  display: grid;
  place-items: center;
  transition: scale 0.35s var(--ease-spring-3);
  animation: float 3.2s var(--ease-in-out-2) infinite alternate;
  animation-delay: calc(var(--index) * -0.8s);
}

.card-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--size-1);
  padding: var(--size-3) var(--size-2) var(--size-2);
}

.card-footer {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 52px;
  padding: var(--size-2);
  border-top: 1px solid hsl(var(--color-primary-hsl) / 0.2);
  background: linear-gradient(to bottom, #0000, #0005);
}

.shine {
  position: absolute;
  inset: 6px;
  z-index: 2;
  overflow: hidden;
  pointer-events: none;
}

.shine > span {
  position: absolute;
  inset: 0;
  translate: -120% 0;
  background: linear-gradient(
    105deg,
    transparent 35%,
    #fff2 45%,
    #fff5 50%,
    #fff2 55%,
    transparent 65%
  );
  mix-blend-mode: overlay;
}

.dimmed {
  .card-stage {
    filter: grayscale(0.85) brightness(0.65);
  }
  .art {
    animation: none;
  }
}

@keyframes float {
  from {
    translate: 0 3px;
  }
  to {
    translate: 0 -3px;
  }
}

@keyframes card-enter {
  from {
    opacity: 0;
    translate: 0 24px;
    scale: 0.96;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shop-card,
  .art {
    animation: none;
  }
}
</style>
