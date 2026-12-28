<script setup lang="ts">
import { sumBy } from 'lodash-es';
import { uppercaseFirstLetter } from '@game/shared';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import {
  FACTIONS,
  type DeckFactionId
} from '@game/engine/src/card/factions/factions';
import { assets } from '@/assets';
import ManaCurve from '@/client-v2/components/ManaCurve.vue';
import { craftingCostOf, type DeckCard } from './useSharedDeck';

/** What a deck is, at a glance: its faction, its mana curve, its types of cards and its cost. */
const { factionId, main, locations } = defineProps<{
  name: string;
  factionId: DeckFactionId | null;
  main: DeckCard[];
  locations: DeckCard[];
  /** on two lines */
  isNarrow?: boolean;
}>();

const summary = computed(() => {
  const count = (cards: DeckCard[], noun: string) => {
    const total = sumBy(cards, 'copies');
    return `${total} ${noun}${total === 1 ? '' : 's'}`;
  };
  return [
    factionId && FACTIONS[factionId].name,
    count(main, 'card'),
    count(locations, 'location')
  ]
    .filter(Boolean)
    .join(' · ');
});

const KINDS = [
  CARD_KINDS.MINION,
  CARD_KINDS.SPELL,
  CARD_KINDS.ARTIFACT,
  CARD_KINDS.SECRET
];
const kinds = computed(() =>
  KINDS.map(kind => {
    const count = sumBy(
      main.filter(({ blueprint }) => blueprint.kind === kind),
      'copies'
    );
    const name = uppercaseFirstLetter(kind.toLowerCase());
    return { kind, count, label: count === 1 ? name : `${name}s` };
  })
);
const craftingCost = computed(() => craftingCostOf([...main, ...locations]));
</script>

<template>
  <header class="deck-summary" :class="{ 'is-narrow': isNarrow }">
    <img
      v-if="factionId"
      class="crest"
      :src="assets[`ui/faction-crest-${factionId.toLowerCase()}`].path"
      alt=""
    />
    <div class="title">
      <h1>{{ name }}</h1>
      <p>{{ summary }}</p>
      <p class="crafting" title="Shards to craft the whole deck">
        Crafting cost
        <img :src="assets['icons/currency-shard'].path" alt="shards" />
        <strong>{{ craftingCost.toLocaleString('en-US') }}</strong>
      </p>
    </div>
    <ul class="kinds" aria-label="Cards by type">
      <li v-for="{ kind, count, label } in kinds" :key="kind">
        <img :src="assets[`ui/card/kind-${kind.toLowerCase()}`].path" alt="" />
        <strong>{{ count }}</strong>
        {{ label }}
      </li>
    </ul>
    <ManaCurve :cards="main" class="curve" />
  </header>
</template>

<style scoped lang="postcss">
.deck-summary {
  display: flex;
  align-items: center;
  gap: 1.4rem;
  padding-bottom: 1.4rem;
}
.crest {
  flex: none;
  height: 6rem;
}
.title {
  flex: 1;
  min-width: 0;
  h1 {
    overflow: hidden;
    padding-bottom: 0.1em;
    font-size: 3rem;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  p {
    font-size: 1.2rem;
    color: var(--soft);
  }
}
.crafting {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  img {
    height: 1.6rem;
  }
  strong {
    font-size: 1.35rem;
    color: var(--bone);
    font-variant-numeric: tabular-nums;
  }
}
.kinds {
  flex: none;
  display: grid;
  grid-template-columns: repeat(2, auto);
  gap: 0.5rem 1.8rem;
  list-style: none;
  font-size: 1.15rem;
  color: var(--soft);
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  img {
    height: 2.2rem;
  }
  strong {
    min-width: 1.1em;
    text-align: right;
    font-size: 1.35rem;
    color: var(--bone);
    font-variant-numeric: tabular-nums;
  }
}
.curve {
  flex: none;
  width: 26rem;
  height: 7rem;
  margin-left: 1.5rem;
}
.is-narrow {
  flex-wrap: wrap;
  /* the crest and the title fill the first line */
  .title {
    flex-basis: calc(100% - 9rem);
  }
  .curve {
    flex: 1;
  }
}
</style>
