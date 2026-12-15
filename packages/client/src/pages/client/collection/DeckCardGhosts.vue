<script setup lang="ts">
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { useCollectionPage } from './useCollectionPage';
import { useDeckCardDrag, type CardFlight } from './useDeckCardDrag';

const FLIGHT_DURATION_MS = 320;

const { deckFactionId, getFoilEffectId, cardSkinId } = useCollectionPage();
const { dragged, pointer, willDrop, flights, endFlight } = useDeckCardDrag();

const vFlight = {
  mounted(el: HTMLElement, { value: flight }: { value: CardFlight }) {
    const toTransform = ({ x, y, width }: CardFlight['from']) =>
      `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${width / el.offsetWidth})`;

    const animation = el.animate(
      [
        { transform: toTransform(flight.from), opacity: 1 },
        { opacity: 0.9, offset: 0.7 },
        { transform: toTransform(flight.to), opacity: 0 }
      ],
      {
        duration: FLIGHT_DURATION_MS,
        easing: 'cubic-bezier(0.3, 0, 0.3, 1)',
        fill: 'both'
      }
    );
    animation.onfinish = () => endFlight(flight.id);
  }
};
</script>

<template>
  <!-- the page has transformed ancestors, fixed elements would be positioned relative to them -->
  <Teleport to="body">
    <div
      v-if="dragged"
      id="dragged-deck-card"
      class="ghost dragged"
      :class="{ 'will-remove': dragged.source === 'deck' && willDrop }"
      :style="{
        transform: `translate(${pointer.x}px, ${pointer.y}px) translate(-50%, -50%)`
      }"
    >
      <BlueprintCard
        :blueprint="dragged.card.blueprint"
        :deck-faction-id="deckFactionId"
        :card-skin-id="cardSkinId"
        :is-foil="dragged.card.isFoil"
        :foil-effect-id="getFoilEffectId(dragged.card.cardId)"
        :is-tilt-enabled="false"
      />
    </div>
    <div
      v-for="flight in flights"
      :key="flight.id"
      v-flight="flight"
      class="ghost"
    >
      <BlueprintCard
        :blueprint="flight.card.blueprint"
        :deck-faction-id="deckFactionId"
        :card-skin-id="cardSkinId"
        :is-foil="flight.card.isFoil"
        :foil-effect-id="getFoilEffectId(flight.card.cardId)"
        :is-tilt-enabled="false"
      />
    </div>
  </Teleport>
</template>

<style scoped lang="postcss">
.ghost {
  --pixel-scale: 1;
  position: fixed;
  top: 0;
  left: 0;
  z-index: 100;
  width: var(--card-v3-width);
  height: var(--card-v3-height);
  pointer-events: none;
  will-change: transform;
  :deep(*) {
    pointer-events: none;
  }
}

.dragged {
  filter: drop-shadow(0 10px 8px hsl(0 0% 0% / 0.5));
  &.will-remove {
    opacity: 0.75;
    filter: drop-shadow(0 0 6px var(--red-6));
  }
}
</style>
