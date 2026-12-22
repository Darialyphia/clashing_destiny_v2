<script setup lang="ts">
import { isDefined } from '@game/shared';

const { cost, baseCost, manaSupply, baseManaSupply } = defineProps<{
  cost: number | string;
  baseCost: number | string;
  manaSupply?: number | string | null;
  baseManaSupply?: number | string | null;
}>();

// a lower cost is a bonus
const costStatus = computed(() => {
  if (!isDefined(baseCost) || baseCost === cost) return '';

  return cost < baseCost ? 'buffed' : 'debuffed';
});

// a higher Supply is a bonus
const supplyStatus = computed(() => {
  if (!isDefined(manaSupply) || !isDefined(baseManaSupply)) return '';
  if (baseManaSupply === manaSupply) return '';

  return manaSupply > baseManaSupply ? 'buffed' : 'debuffed';
});
</script>

<template>
  <div class="mana-cost parallax" :class="costStatus">
    <div
      class="dual-text"
      :data-text="cost"
      style="
        --dual-text-stroke-offset-y: calc(-2px * var(--pixel-scale));
        --dual-text-stroke: calc(1.5px * var(--pixel-scale));
      "
    >
      {{ cost }}
    </div>
  </div>
  <div class="supply parallax" :class="supplyStatus">
    <div
      v-if="isDefined(manaSupply)"
      class="dual-text"
      :data-text="`+${manaSupply}`"
      style="
        --dual-text-stroke-offset-y: calc(-2px * var(--pixel-scale));
        --dual-text-stroke: calc(1.5px * var(--pixel-scale));
      "
    >
      +{{ manaSupply ?? 0 }}
    </div>
  </div>
</template>

<style scoped lang="postcss">
.mana-cost {
  position: absolute;
  top: calc(-2px * var(--pixel-scale));
  left: calc(0px * var(--pixel-scale));
  background-image: url('@/assets/ui/card/v3/mana-cost.png');
  background-size: cover;
  font-weight: var(--font-weight-7);
  font-size: calc(var(--pixel-scale) * 16px);
  width: calc(29px * var(--pixel-scale));
  height: calc(29px * var(--pixel-scale));
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  z-index: 0;
  color: transparent;
}

.buffed {
  --top-color: var(--green-2);
  --bottom-color: var(--green-6);
}
.debuffed {
  --top-color: var(--red-3);
  --bottom-color: var(--red-6);
}

.supply {
  position: absolute;
  top: calc(30px * var(--pixel-scale));
  left: calc(4px * var(--pixel-scale));
  font-size: calc(var(--pixel-scale) * 12px);
  font-weight: var(--font-weight-9);
  z-index: 0;
  width: calc(18px * var(--pixel-scale));
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  background-image: url('@/assets/ui/card/v3/mana-supply.png');
  background-size: cover;
  color: transparent;
}
</style>
