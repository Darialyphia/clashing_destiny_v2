<script setup lang="ts">
import gsap from 'gsap';
import { domToPng } from 'modern-screenshot';
import { useLocalStorage } from '@vueuse/core';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { assets } from '@/assets';
import { useRecentCardChanges } from '@/balance/composables/useRecentCardChanges';
import {
  CRAFTING_COST_PER_RARITY,
  FOIL_CRAFTING_COST_MULTIPLIER
} from '@game/api';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import { useToast } from '@/ui/composables/useToast';
import CardFilterDetails from './CardFilterDetails.vue';
import CardFilterDrawer from './CardFilterDrawer.vue';
import CardGrid from './CardGrid.vue';
import CardTile from './CardTile.vue';
import { ALL_CARDS, maxCopies, type PoolCard } from './card-pool';
import {
  FILTER_FACTIONS,
  type CardFilters,
  type FilterToggle
} from './useCardFilters';
import { useCollection } from './useCollection';

/** Every card, owned or not. While a deck is edited, a click puts a card in it. */
const { filters } = defineProps<{ filters: CardFilters }>();
const emit = defineEmits<{
  inspect: [card: CardBlueprint, isFoil: boolean];
}>();

const { scale, isCompact, playSound, fx, isMotionReduced } = useStage();
const { add: addToast } = useToast();
const {
  areCardsLoading,
  cardsError,
  findOwned,
  ownedCopies,
  builder,
  isEditing,
  openedDeck,
  copiesInDeck,
  refusal,
  addToDeck
} = useCollection();

// phones only have room for two cards at the full size
const cardScale = computed(() => (isCompact.value ? 1 : 2));

// --- filters
const { picked, search, isPicked, detailCount } = filters;
const isFoil = computed(() => picked.value.isFoil);
const areDetailsShown = useLocalStorage('collection-filter-details', true);
const { days } = useRecentCardChanges();
const newIds = computed(
  () =>
    new Set(
      (days.value ?? [])
        .flatMap(({ entries }) => entries)
        .filter(({ change }) => !change)
        .map(({ id }) => id)
    )
);
const toggles = computed<FilterToggle[]>(() => [
  // there is none after a while: nothing to filter then
  ...(newIds.value.size || picked.value.isNew
    ? [{ id: 'isNew' as const, label: 'New' }]
    : []),
  { id: 'isMissing' as const, label: 'Not owned' },
  { id: 'isFoil' as const, label: 'Foil' }
]);

const deckFactionId = computed(() =>
  isEditing.value ? builder.value.factionId : null
);
const cards = computed(() =>
  ALL_CARDS.filter(card => {
    const owned = ownedCopies(card, isFoil.value);
    // what can't be collected only shows up for who has it
    if (!card.collectable && !owned) return false;
    if (picked.value.isMissing && owned) return false;
    if (picked.value.isNew && !newIds.value.has(card.id)) return false;
    return filters.matches(card, deckFactionId.value);
  })
);
// remounts the grid, so that the cards are dealt again
const gridKey = computed(() => JSON.stringify(picked.value));
watch(gridKey, () => playSound('sfx_ui_nextpage'));

const craftCost = (card: PoolCard) =>
  CRAFTING_COST_PER_RARITY[card.rarity] *
  (isFoil.value ? FOIL_CRAFTING_COST_MULTIPLIER : 1);

// --- adding to the deck
const add = async (card: PoolCard, tile: HTMLElement) => {
  const reason = refusal(card, isFoil.value);
  if (reason) {
    playSound('cancel-interaction-low');
    addToast({ title: reason, key: 'deck-refusal', duration: 2500 });
    if (!isMotionReduced.value) {
      gsap.fromTo(
        tile,
        { x: -9 * scale.value },
        { x: 0, duration: 0.5, ease: 'elastic.out(1.6, 0.15)', clearProps: 'x' }
      );
    }
    return;
  }
  playSound('whoosh3');
  addToDeck(card, isFoil.value);
  await nextTick();
  fly(card, tile);
};
/** a copy of the card shrinks into its row of the deck */
const fly = (card: PoolCard, tile: HTMLElement) => {
  const list = document.querySelector('#deck-cards');
  if (isMotionReduced.value || !list || !tile.firstElementChild) return;
  const row =
    list.querySelector(`[data-card="${findOwned(card, isFoil.value)?.id}"]`) ??
    list.querySelector(`[data-blueprint="${card.id}"]`);
  row?.scrollIntoView({ block: 'nearest' });

  const from = tile.getBoundingClientRect();
  const to = centerOf(row ?? list);
  const ghost = document.createElement('div');
  ghost.className = 'card-ghost';
  Object.assign(ghost.style, {
    left: `${from.left}px`,
    top: `${from.top}px`
  });
  ghost.style.setProperty('--pixel-scale', String(cardScale.value));
  ghost.append(tile.firstElementChild.cloneNode(true));
  document.querySelector('.client-v2')!.append(ghost);

  const duration = 0.42;
  gsap
    .timeline({ onComplete: () => ghost.remove() })
    .to(ghost, {
      x: to.x - (from.left + from.width / 2),
      duration,
      ease: 'power2.in'
    })
    .to(
      ghost,
      {
        y: to.y - (from.top + from.height / 2),
        scale: 0.1,
        rotate: 14,
        duration,
        ease: 'power1.in'
      },
      0
    )
    .call(() =>
      fx.value.burst({
        ...to,
        colors: ['#ffffff', openedDeck.value?.accent ?? '#ffffff'],
        count: 18,
        power: 0.7
      })
    );
};

const onCard = (card: PoolCard, event: MouseEvent) => {
  // a card that isn't owned can only be crafted
  if (isEditing.value && ownedCopies(card, isFoil.value) > 0) {
    void add(card, event.currentTarget as HTMLElement);
  } else emit('inspect', card, isFoil.value);
};

// --- a picture of the card, for whoever works on the game
const isDev = import.meta.env.DEV;
const screenshot = async (card: PoolCard, event: MouseEvent) => {
  const front = (event.currentTarget as HTMLElement)
    .closest('li')
    ?.querySelector<HTMLElement>('.card-front');
  // the card is not rendered yet
  if (!front) return;
  const link = document.createElement('a');
  link.href = await domToPng(front, { backgroundColor: 'transparent' });
  link.download = `${card.id}.png`;
  link.click();
};
</script>

<template>
  <section class="browser" aria-label="Cards">
    <CardFilterDrawer
      v-if="isCompact"
      :filters="filters"
      :toggles="toggles"
      :count="cards.length"
    />
    <div v-else class="filters" data-in>
      <button
        v-for="faction in FILTER_FACTIONS"
        :key="faction.id"
        class="crest"
        :aria-label="faction.name"
        :aria-pressed="isPicked('factionIds', faction.id)"
        :title="faction.name"
        @click="filters.toggle('factionIds', faction.id)"
      >
        <img
          :src="assets[`ui/faction-crest-${faction.id.toLowerCase()}`].path"
          alt=""
        />
      </button>
      <button
        class="more"
        :aria-expanded="areDetailsShown"
        @click="areDetailsShown = !areDetailsShown"
      >
        <span class="i-mdi-tune-variant" />
        Filters
        <em v-if="detailCount">{{ detailCount }}</em>
      </button>
      <div class="toggles">
        <button
          v-for="{ id, label } in toggles"
          :key="id"
          :aria-pressed="picked[id]"
          @click="picked[id] = !picked[id]"
        >
          {{ label }}
        </button>
      </div>
      <input
        v-model="search"
        class="field search"
        type="search"
        placeholder="Search a card"
        aria-label="Search a card"
      />
      <span class="count">
        {{ cards.length }} {{ cards.length === 1 ? 'card' : 'cards' }}
      </span>
      <CardFilterDetails
        v-if="areDetailsShown"
        :filters="filters"
        class="filter-details"
      />
    </div>

    <p v-if="cardsError" class="empty" role="alert">
      Your cards could not be loaded. Reload the page to try again.
    </p>
    <p v-else-if="areCardsLoading" class="empty">Loading your cards…</p>
    <p v-else-if="!cards.length" class="empty">
      No card matches. Clear the search or a filter.
    </p>
    <CardGrid
      v-else
      v-slot="{ card }"
      :key="gridKey"
      :cards="cards"
      :card-scale="cardScale"
    >
      <CardTile
        :card="card"
        :is-foil="isFoil"
        :skin-id="(isEditing && openedDeck?.skinId) || undefined"
        :foil-effect-id="
          isEditing
            ? builder.getCardFoilEffectId(findOwned(card, true)?.id ?? '')
            : null
        "
        :deck-faction-id="deckFactionId"
        :is-missing="ownedCopies(card, isFoil) === 0"
        :is-spent="isEditing && copiesInDeck(card) >= maxCopies(card)"
        @click="onCard(card, $event)"
        @contextmenu.prevent="emit('inspect', card, isFoil)"
      />
      <p class="caption">
        <template v-if="ownedCopies(card, isFoil) === 0">
          <template v-if="craftCost(card)">
            Craft for
            <img :src="assets['icons/currency-shard'].path" alt="shards" />
            {{ craftCost(card) }}
          </template>
          <template v-else>Not owned</template>
        </template>
        <template v-else-if="isEditing">
          <span
            class="pips"
            role="img"
            :aria-label="`${copiesInDeck(card)} of ${maxCopies(card)} in deck`"
          >
            <i
              v-for="n in maxCopies(card)"
              :key="n"
              :class="{ 'is-in': n <= copiesInDeck(card) }"
            />
          </span>
          <button class="details" @click="emit('inspect', card, isFoil)">
            Details
          </button>
        </template>
        <template v-else>{{ ownedCopies(card, isFoil) }} owned</template>
        <button
          v-if="isDev"
          class="screenshot"
          :aria-label="`Screenshot ${card.name}`"
          title="Screenshot"
          @click="screenshot(card, $event)"
        >
          <span class="i-mdi-camera" />
        </button>
      </p>
    </CardGrid>
  </section>
</template>

<style scoped lang="postcss">
.browser {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  padding-bottom: 1rem;
}
.crest {
  padding: 0.35rem;
  opacity: 0.65;
  transition:
    scale 0.45s var(--spring),
    opacity 0.2s,
    filter 0.2s;
  img {
    height: 3rem;
  }
  &:hover {
    opacity: 1;
    scale: 1.12;
  }
  &[aria-pressed='true'] {
    opacity: 1;
    scale: 1.2;
    filter: drop-shadow(0 0 0.6rem var(--cyan));
  }
}
.filter-details {
  width: 100%;
  margin-top: 0.6rem;
}
.more {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-left: 0.8rem;
  em {
    padding: 0.05rem 0.45rem;
    font-size: 0.95rem;
    font-style: normal;
    font-weight: 900;
    color: var(--ink);
    background: var(--cyan);
  }
  &[aria-expanded='true'] {
    color: var(--cyan);
  }
}
.toggles {
  display: flex;
  gap: 0.35rem;
}
.more,
.toggles button {
  padding: 0.6rem 0.9rem;
  font-size: 1.1rem;
  font-weight: 700;
  white-space: nowrap;
  background: var(--surface);
  &:hover {
    background: var(--raised);
  }
}
.toggles {
  button {
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
}
.filters .search {
  width: 14rem;
  min-width: 0;
  margin-left: auto;
  font-size: 1.1rem;
}
.count {
  min-width: 5.6rem;
  white-space: nowrap;
  text-align: right;
  font-size: 1.1rem;
  color: var(--mute);
  font-variant-numeric: tabular-nums;
}

.caption {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  padding-top: 0.5rem;
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--soft);
  font-variant-numeric: tabular-nums;
  img {
    height: 1.5rem;
  }
}
.pips {
  display: flex;
  gap: 0.25rem;
  i {
    width: 0.8rem;
    height: 0.8rem;
    background: #ffffff33;
    transition: scale 0.5s var(--spring);
    &.is-in {
      background: var(--cyan);
      scale: 1.2;
    }
  }
}
.details {
  margin-left: 0.6rem;
  font-weight: 400;
  text-decoration: underline;
  text-underline-offset: 0.25em;
  &:hover {
    color: white;
  }
}
.screenshot {
  position: absolute;
  right: 0;
  display: flex;
  padding: 0.2rem;
  opacity: 0.5;
  &:hover {
    opacity: 1;
  }
}
.empty {
  padding: 6rem 0;
  font-size: 1.3rem;
  text-align: center;
  color: var(--mute);
}
</style>
