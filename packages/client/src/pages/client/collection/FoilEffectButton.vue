<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { getFoilEffect } from '@game/engine/src/card/foil-effects';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';

const { effectId } = defineProps<{ effectId: string | null }>();

const effect = computed(() => getFoilEffect(effectId));
const display = computed(() => FOIL_EFFECT_DISPLAY[effect.value.id]);
const label = computed(() => `Foil effect: ${effect.value.name}`);
</script>

<template>
  <!-- the row it is in removes its card when clicked and can be dragged -->
  <button
    class="foil-effect-button"
    :aria-label="label"
    :title="label"
    :style="{ color: display.color }"
    @pointerdown.stop
  >
    <Icon :icon="display.icon" />
  </button>
</template>

<style scoped lang="postcss">
.foil-effect-button {
  display: grid;
  place-items: center;
  width: 1.75rem;
  aspect-ratio: 1;
  flex-shrink: 0;
  font-size: 1.25rem;
  background: #000a;
  border: solid 1px currentColor;
  border-radius: var(--radius-round);
  transition: scale 0.15s;

  &:hover {
    scale: 1.15;
  }
}
</style>
