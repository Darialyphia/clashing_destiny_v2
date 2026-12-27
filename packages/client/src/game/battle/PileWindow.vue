<script setup lang="ts">
import { Icon } from '@iconify/vue';
import BattleCard from './BattleCard.vue';
import type { Battle } from './battle';
import ClockBadge from './ClockBadge.vue';
import { useBattleStage } from './useBattleStage';
import { usePanels, type PileId } from './usePanels';
import { useTurns } from './useTurns';
import { useSwipeScroll } from './useSwipeScroll';

/** The cards that a player has discarded or banished, the last one first. */
const { players } = defineProps<{ players: Battle['players'] }>();
const { unit, isPhone } = useBattleStage();
const { pile: open, openPile, close } = usePanels();
const { watched } = useTurns();

useSwipeScroll(useTemplateRef<HTMLElement>('row'));

const scale = computed(() => (isPhone.value ? 1.5 : 1.7));
const owner = computed(() => open.value && players[open.value.side]);
const cards = computed(() =>
  open.value && owner.value ? owner.value[open.value.pile].toReversed() : []
);
const TABS: { id: PileId; label: string }[] = [
  { id: 'discardPile', label: 'Discard pile' },
  { id: 'banishPile', label: 'Banished' }
];
</script>

<template>
  <Transition name="pile">
    <section
      v-if="open && owner"
      class="pile"
      role="dialog"
      :aria-label="`The piles of ${owner.name}`"
      @click.self="close"
    >
      <header>
        <h2>
          {{ open.side === 'mine' && !watched ? 'Your cards' : owner.name }}
        </h2>
        <ClockBadge class="seconds" />
        <button
          v-for="tab in TABS"
          :key="tab.id"
          class="tab px-cut"
          :aria-pressed="open.pile === tab.id"
          @click="openPile(open.side, tab.id)"
        >
          {{ tab.label }}
          <b>{{ owner[tab.id].length }}</b>
        </button>
        <button class="close" aria-label="Close" @click="close">
          <Icon icon="mdi:close" />
        </button>
      </header>
      <ul v-if="cards.length" :key="open.pile" ref="row" @click.self="close">
        <li v-for="card in cards" :key="card.id">
          <BattleCard
            :face="card.face"
            :style="{ '--pixel-scale': scale * unit }"
          />
        </li>
      </ul>
      <p v-else>No cards here yet.</p>
    </section>
  </Transition>
</template>

<style scoped lang="postcss">
.pile {
  position: absolute;
  z-index: 29;
  inset: 0;
  display: flex;
  flex-direction: column;
  padding: 0 var(--safe-right) 0 var(--safe-left);
  background: radial-gradient(ellipse 80% 80%, #0d0a11e0, #0d0a11f5);
}
header {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 16);
  padding: calc(var(--u) * 60) calc(var(--u) * 120) calc(var(--u) * 10);
  .is-phone & {
    gap: calc(var(--u) * 8);
    padding: calc(var(--u) * 6) calc(var(--u) * 10);
  }
}
h2 {
  margin: 0 auto 0 0;
  font: 700 calc(var(--u) * 40) / 1.2 var(--display);
  color: #fff1d4;
  .is-phone & {
    font-size: calc(var(--u) * 19);
  }
}
.seconds {
  font-size: calc(var(--u) * 32);
  .is-phone & {
    font-size: calc(var(--u) * 18);
  }
}
.tab {
  padding: 0.55em 1.3em;
  font: 700 calc(var(--u) * 24) / 1 var(--display);
  color: #cfc4b6;
  background: #3a3441;
  b {
    margin-left: 0.3em;
    color: var(--gold);
  }
  &[aria-pressed='true'] {
    color: var(--ink);
    background: var(--gold);
    b {
      color: inherit;
    }
  }
  .is-phone & {
    padding: 0.85em 1.1em;
    font-size: calc(var(--u) * 14);
  }
}
.close {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 60);
  aspect-ratio: 1;
  font-size: calc(var(--u) * 40);
  color: var(--gold);
  .is-phone & {
    width: calc(var(--u) * 42);
    font-size: calc(var(--u) * 26);
  }
}
ul {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-wrap: wrap;
  align-content: safe center;
  justify-content: center;
  gap: calc(var(--u) * 26);
  padding: calc(var(--u) * 24) calc(var(--u) * 110) calc(var(--u) * 60);
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--bronze) #0000;
  /* a single line that slides under the finger */
  .is-phone & {
    flex-wrap: nowrap;
    align-items: center;
    align-content: normal;
    justify-content: safe center;
    gap: calc(var(--u) * 10);
    padding: 0 calc(var(--u) * 14) calc(var(--u) * 14);
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior: contain;
    touch-action: pan-x;
    scrollbar-width: none;
    user-select: none;
    /* a card alone only lets a finger go up and down */
    &:deep(.card-perspective-wrapper) {
      touch-action: pan-x;
    }
  }
}
li {
  flex: none;
}
p {
  margin: auto;
  font: 600 calc(var(--u) * 28) / 1.2 var(--display);
  color: #cfc4b6;
  .is-phone & {
    font-size: calc(var(--u) * 17);
  }
}
.pile-enter-active,
.pile-leave-active {
  transition: opacity 0.16s ease;
}
.pile-enter-from,
.pile-leave-to {
  opacity: 0;
}
</style>
