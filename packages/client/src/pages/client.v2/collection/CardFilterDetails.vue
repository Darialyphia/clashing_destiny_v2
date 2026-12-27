<script setup lang="ts">
import { uppercaseFirstLetter } from '@game/shared';
import { assets } from '@/assets';
import {
  CARD_RARITIES,
  COSTS,
  KINDS,
  SUPPLIES,
  TOP_COST,
  type CardFilters
} from './useCardFilters';

/** What a card is, besides its faction: its type, rarity, mana cost and supply. */
const { filters } = defineProps<{ filters: CardFilters }>();
const { isPicked, toggle, detailCount, clearDetails } = filters;

const labelOf = (id: string) => uppercaseFirstLetter(id.toLowerCase());
const costLabel = (cost: number) =>
  cost === TOP_COST ? `${cost}+` : String(cost);
</script>

<template>
  <div class="card-filters" data-in>
    <fieldset>
      <legend>Type</legend>
      <button
        v-for="kind in KINDS"
        :key="kind"
        class="icon"
        :aria-label="labelOf(kind)"
        :title="labelOf(kind)"
        :aria-pressed="isPicked('kinds', kind)"
        @click="toggle('kinds', kind)"
      >
        <img :src="assets[`ui/card/kind-${kind.toLowerCase()}`].path" alt="" />
      </button>
    </fieldset>
    <fieldset>
      <legend>Rarity</legend>
      <button
        v-for="rarity in CARD_RARITIES"
        :key="rarity"
        class="icon"
        :aria-label="labelOf(rarity)"
        :title="labelOf(rarity)"
        :aria-pressed="isPicked('rarities', rarity)"
        @click="toggle('rarities', rarity)"
      >
        <img :src="assets[`ui/card/rarity-${rarity}`].path" alt="" />
      </button>
    </fieldset>
    <fieldset>
      <legend>Mana</legend>
      <button
        v-for="cost in COSTS"
        :key="cost"
        class="coin"
        :aria-label="`Costs ${costLabel(cost)}`"
        :aria-pressed="isPicked('costs', cost)"
        @click="toggle('costs', cost)"
      >
        {{ costLabel(cost) }}
      </button>
    </fieldset>
    <fieldset>
      <legend>Supply</legend>
      <button
        v-for="supply in SUPPLIES"
        :key="supply"
        class="coin supply"
        :aria-label="`Supplies ${supply}`"
        :aria-pressed="isPicked('supplies', supply)"
        @click="toggle('supplies', supply)"
      >
        +{{ supply }}
      </button>
    </fieldset>
    <button v-if="detailCount" class="clear" @click="clearDetails">
      Clear
    </button>
  </div>
</template>

<style scoped lang="postcss">
.card-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1.8rem;
  padding: 0.55rem 1.1rem;
  background: var(--surface);
}
fieldset {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0;
  border: 0;
}
legend {
  float: left;
  margin-right: 0.45rem;
  font-size: 1.1rem;
  color: var(--mute);
}
fieldset > button {
  display: grid;
  place-items: center;
  padding: 0;
  transition:
    scale 0.4s var(--spring),
    filter 0.2s;
  &:hover {
    scale: 1.14;
  }
  &:active {
    scale: 0.94;
  }
  /* once something is picked, the rest of its group steps back */
  fieldset:has([aria-pressed='true']) &:not([aria-pressed='true'], :hover) {
    filter: brightness(0.5) saturate(0.6);
  }
  &[aria-pressed='true'] {
    scale: 1.12;
    filter: drop-shadow(0 0 0.12rem var(--cyan))
      drop-shadow(0 0 0.5rem var(--cyan));
  }
}
.icon {
  width: 2.5rem;
  height: 2.5rem;
  img {
    height: 2.25rem;
    image-rendering: pixelated;
  }
}
.coin {
  width: 2.6rem;
  height: 2.6rem;
  font-size: 1.25rem;
  font-weight: 900;
  text-align: center;
  text-shadow:
    0 0 0.2rem #000,
    0 0 0.3rem #000,
    0 0 0.3rem #000;
  background: url('@/assets/ui/card/v3/mana-cost.png') center / contain
    no-repeat;
  image-rendering: pixelated;
}
.supply {
  font-size: 1.15rem;
  background-image: url('@/assets/ui/card/v3/mana-supply.png');
}
.clear {
  margin-left: auto;
  font-size: 1.1rem;
  color: var(--cyan);
  text-decoration: underline;
  text-underline-offset: 0.25em;
  &:hover {
    color: white;
  }
}
</style>
