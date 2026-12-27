<script setup lang="ts">
import { useBattleFx } from './useBattleFx';
import { useBattleStage } from './useBattleStage';

/** One of the numbers of a unit, drawn as on the cards but readable on its own at small sizes. */
const { stat, value, base, scale } = defineProps<{
  stat: 'commandment' | 'atk' | 'hp' | 'durability';
  value: number;
  /** what it is when nothing changed it */
  base: number;
  scale: number;
}>();
const { unit } = useBattleStage();
const { animate } = useBattleFx();
const chip = useTemplateRef('chip');
// up for a gain, a shake for a loss
watch(
  () => value,
  (now, before) => {
    const isGain = now > before;
    const glow = isGain ? '#8dff9b' : '#ff5a4d';
    animate(
      chip.value,
      [
        { transform: 'none', filter: 'none' },
        {
          transform: isGain
            ? 'translateY(-22%) scale(1.75)'
            : 'scale(1.6) rotate(-10deg)',
          filter: `brightness(1.6) drop-shadow(0 0 6px ${glow})`,
          offset: 0.25
        },
        {
          transform: isGain ? 'scale(1.15)' : 'scale(1.15) rotate(6deg)',
          offset: 0.6
        },
        { transform: 'none', filter: 'none' }
      ],
      { duration: 520, easing: 'ease-out' }
    );
  },
  { flush: 'post' }
);
</script>

<template>
  <span
    ref="chip"
    class="chip"
    :class="[stat, { up: value > base, down: value < base }]"
    :style="{ '--s': `${scale * unit}px` }"
  >
    {{ value }}
  </span>
</template>

<style scoped lang="postcss">
.chip {
  display: block;
  width: calc(var(--s) * 32);
  height: calc(var(--s) * 20);
  padding-left: calc(var(--s) * 15);
  background-size: 100% 100%;
  image-rendering: pixelated;
  text-align: center;
  font:
    900 calc(var(--s) * 15) / calc(var(--s) * 20) 'Lato',
    sans-serif;
  color: #fff3d0;
  -webkit-text-stroke: calc(var(--s) * 3.5) #0d0a11;
  paint-order: stroke fill;
  &.up {
    color: #8dff9b;
  }
  &.down {
    color: #ff8f8f;
  }
}
.commandment {
  background-image: url('@/assets/ui/card/v3/commandment.png');
}
.atk {
  background-image: url('@/assets/ui/card/v3/attack.png');
}
.hp {
  background-image: url('@/assets/ui/card/v3/health.png');
}
.durability {
  background-image: url('@/assets/ui/card/v3/durability.png');
}
</style>
