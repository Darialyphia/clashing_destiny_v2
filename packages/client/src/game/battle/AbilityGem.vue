<script setup lang="ts">
import type { BattleAbility } from './useAbilities';
import { useBattleStage } from './useBattleStage';

/**
 * An ability of a card, on the card itself, with its name while the mouse is over it.
 * On a phone it's too small to be touched: it's used from the card's details.
 */
const { ability, scale } = defineProps<{
  ability: BattleAbility;
  scale: number;
}>();
const emit = defineEmits<{ use: [] }>();
const { unit, isPhone } = useBattleStage();
const onClick = (event: MouseEvent) => {
  if (isPhone.value) return;
  event.stopPropagation();
  emit('use');
};
</script>

<template>
  <component
    :is="isPhone ? 'span' : 'button'"
    class="ability"
    :class="{ 'is-off': ability.whyNot }"
    :aria-label="`${ability.label}, ${ability.manaCost} mana`"
    :aria-disabled="!!ability.whyNot"
    :style="{ '--s': `${scale * unit}px` }"
    @pointerdown="isPhone || $event.stopPropagation()"
    @click="onClick"
  >
    <i class="gem" />
    <b v-if="!isPhone" class="px-cut plaque label">
      <span>{{ ability.label }}</span>
    </b>
  </component>
</template>

<style scoped lang="postcss">
.ability {
  position: relative;
  display: block;
  padding: 0;
  width: calc(var(--s) * 25);
  aspect-ratio: 1;
}
button.ability {
  pointer-events: auto;
}
.gem {
  position: absolute;
  inset: 0;
  background: url('@/assets/ui/card/v3/ability.png') center / 100% 100%;
  image-rendering: pixelated;
  filter: drop-shadow(0 calc(var(--s) * 2) calc(var(--s) * 2) #0d0a11);
  transition:
    scale 0.25s var(--spring),
    filter 0.15s;
  .is-off > & {
    background-image: url('@/assets/ui/card/v3/ability-disabled.png');
  }
  button:not(.is-off):hover > & {
    scale: 1.22;
    filter: drop-shadow(0 0 calc(var(--s) * 3) #ffe9ad) brightness(1.25);
  }
}
/* what it does, over the card */
.ability > .label {
  position: absolute;
  left: 50%;
  bottom: calc(100% + var(--s) * 5);
  padding: 0.35em 1em;
  white-space: nowrap;
  font: 600 1.25em / 1.2 var(--display);
  color: #fff1d4;
  pointer-events: none;
  opacity: 0;
  translate: -50% 25%;
  transition:
    opacity 0.12s ease,
    translate 0.18s var(--ease-out-3);
  .ability:hover > &,
  .ability:focus-visible > & {
    opacity: 1;
    translate: -50% 0;
  }
  .is-off > & {
    color: var(--soft);
  }
}
</style>
