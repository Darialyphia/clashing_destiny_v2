<script setup lang="ts">
import type { FactionId } from '@game/engine/src/card/factions/factions';
import { supplyInDeck } from '@/card/deck-supply';
import CardStrip from '@/client-v2/components/CardStrip.vue';
import type { PoolCard } from '@/pages/client.v2/collection/card-pool';

/** A line of the compact list: all the copies of a card. */
const { card, copies, missing, deckFactionId } = defineProps<{
  card: PoolCard;
  copies: number;
  /** the copies the player doesn't own */
  missing: number;
  deckFactionId: FactionId | null;
}>();

const supply = computed(() => supplyInDeck(card, deckFactionId));
const isSupplyReduced = computed(
  () => supply.value !== undefined && supply.value !== card.manaSupply
);
</script>

<template>
  <button class="deck-row" :class="{ 'is-missing': missing === copies }">
    <span class="cost">{{ card.manaCost }}</span>
    <span class="name">
      {{ card.name }}
      <small v-if="missing">{{ missing }} missing</small>
    </span>
    <CardStrip :card="card" class="art" />
    <span
      v-if="supply !== undefined"
      class="supply"
      :class="{ 'is-reduced': isSupplyReduced }"
      :title="isSupplyReduced ? 'Off-faction: 1 less Supply' : 'Supply'"
    >
      +{{ supply }}
    </span>
    <span class="copies">×{{ copies }}</span>
  </button>
</template>

<style scoped lang="postcss">
.deck-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  width: 100%;
  height: 3.1rem;
  padding: 0 0.9rem 0 0.45rem;
  font-size: 1.25rem;
  font-weight: 700;
  background: linear-gradient(90deg, var(--raised), var(--surface));
  &:hover {
    background: linear-gradient(90deg, #5a4a66, var(--surface));
  }
}
.is-missing {
  .cost,
  .art,
  .supply,
  .copies {
    filter: grayscale(0.8) brightness(0.6);
  }
  .name {
    color: var(--mute);
  }
}
.cost,
.supply {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  font-weight: 900;
  text-shadow:
    0 0 0.2rem #000,
    0 0 0.3rem #000;
}
.cost {
  width: 2.4rem;
  height: 2.4rem;
  &:not(:empty) {
    background: url('@/assets/ui/card/v3/mana-cost.png') center / contain
      no-repeat;
  }
}
.supply {
  width: 2.1rem;
  height: 2.1rem;
  background: url('@/assets/ui/card/v3/mana-supply.png') center / contain
    no-repeat;
  &.is-reduced {
    color: var(--red-4);
  }
}
.name {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-shadow: 0 0.08rem 0.3rem var(--ink);
  small {
    margin-left: 0.4rem;
    font-size: 1.05rem;
    color: #ffc58a;
  }
}
.art {
  position: absolute;
  right: 6rem;
  width: 9rem;
  height: 100%;
  mask: linear-gradient(90deg, #0000, #000 35% 75%, #0000);
}
.copies {
  width: 1.8rem;
  text-align: right;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}
</style>
