<script setup lang="ts">
import { useIntersectionObserver } from '@vueuse/core';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { FactionId } from '@game/engine/src/card/factions/factions';
import BlueprintCard from '@/card/components/BlueprintCard.vue';

/** A card of the collection. It only exists while it is near the screen: cards are slow to render. */
const { card, isFoil = false } = defineProps<{
  card: CardBlueprint;
  isFoil?: boolean;
  foilEffectId?: string | null;
  skinId?: string;
  deckFactionId?: FactionId | null;
  /** not owned: shown faded */
  isMissing?: boolean;
  /** no more copies fit in the deck */
  isSpent?: boolean;
}>();

const root = useTemplateRef('root');
const isNear = ref(false);
const scroller = shallowRef<HTMLElement | null>(null);
onMounted(() => {
  scroller.value = root.value!.closest<HTMLElement>('.scroll');
});
useIntersectionObserver(
  root,
  entries => {
    isNear.value = entries.at(-1)!.isIntersecting;
  },
  { root: scroller, rootMargin: '60% 0px' }
);
</script>

<template>
  <button
    ref="root"
    class="card-tile"
    :class="{ 'is-missing': isMissing, 'is-spent': isSpent }"
    :aria-label="card.name"
  >
    <BlueprintCard
      v-if="isNear"
      :blueprint="card"
      :foil-effect-id="foilEffectId"
      :card-skin-id="skinId"
      :deck-faction-id="deckFactionId"
      v-bind="{ 'is-foil': isFoil }"
    />
  </button>
</template>

<style scoped lang="postcss">
.card-tile {
  display: block;
  width: calc(var(--card-v3-width) * var(--pixel-scale));
  height: calc(var(--card-v3-height) * var(--pixel-scale));
  transition:
    transform 0.5s var(--spring),
    filter 0.25s;
  &:hover {
    transform: translateY(-0.6rem) scale(1.0125);
    filter: drop-shadow(0 1.4rem 1rem rgb(from var(--ink) r g b / 0.7))
      brightness(1.08);
  }
  &:active {
    transform: scale(0.98);
  }
  &.is-missing {
    filter: grayscale(0.7) brightness(0.55);
    &:hover {
      filter: grayscale(0.35) brightness(0.8);
    }
  }
  &.is-spent {
    filter: brightness(0.5);
  }
}
</style>
