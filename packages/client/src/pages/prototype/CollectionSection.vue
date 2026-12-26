<script setup lang="ts">
import gsap from 'gsap';
import { useLocalStorage } from '@vueuse/core';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { FACTION_IDS, FACTIONS } from '@game/engine/src/card/factions/factions';
import { assets } from '@/assets';
import CardFilterDetails from './CardFilterDetails.vue';
import { createCardFilters } from './cardFilters';
import CardInspector from './CardInspector.vue';
import CardTile from './CardTile.vue';
import DeckEditor from './DeckEditor.vue';
import DeckLook from './DeckLook.vue';
import PixelSprite from './PixelSprite.vue';
import {
  cardId,
  craftCost,
  DECK_FACTIONS,
  maxCopies,
  POOL,
  type PoolCard
} from './prototypeCollection';
import { NEW_CARDS } from './prototypeData';
import { centerOf, usePrototype } from './usePrototype';

const {
  scale,
  isCompact,
  collectionFilter,
  collection,
  deckIndex,
  selectDeck,
  inspected,
  inspect,
  playSound,
  toast,
  fx,
  isMotionReduced
} = usePrototype();
const { decks, builder, isEditing, editedDeck, ownedCopies, copiesInDeck } =
  collection;

// phones only have room for two cards at the full size
const cardScale = computed(() => (isCompact.value ? 1 : 1.5));

// --- filters
const crests = Object.values(FACTIONS).filter(faction =>
  POOL.some(card => card.factionId === faction.id)
);
const filters = createCardFilters();
const { picked, isPicked, detailCount } = filters;
// phones have little room above the cards
const areDetailsShown = useLocalStorage(
  'prototype-card-filters',
  !isCompact.value
);
const isMissing = ref(false);
const isFoil = ref(false);
const search = ref('');

const cards = computed(() => {
  const query = search.value.trim().toLowerCase();
  return POOL.filter(card => {
    if (query && !card.name.toLowerCase().includes(query)) return false;
    if (collectionFilter.value === 'new' && !NEW_CARDS.includes(card.id)) {
      return false;
    }
    if (isMissing.value && ownedCopies(card, isFoil.value) > 0) return false;
    return filters.matches(
      card,
      isEditing.value ? builder.value.factionId : null
    );
  });
});
// remounts the grid, so that the cards are dealt again
const gridKey = computed(() =>
  [
    ...Object.values(picked),
    collectionFilter.value,
    isMissing.value,
    isFoil.value
  ].join('-')
);

const toggles = [
  {
    label: 'New',
    isOn: computed(() => collectionFilter.value === 'new'),
    toggle: () =>
      (collectionFilter.value =
        collectionFilter.value === 'new' ? 'all' : 'new')
  },
  {
    label: 'Not owned',
    isOn: isMissing,
    toggle: () => (isMissing.value = !isMissing.value)
  },
  {
    label: 'Foil',
    isOn: isFoil,
    toggle: () => (isFoil.value = !isFoil.value)
  }
];
watch(gridKey, () => playSound('sfx_ui_nextpage'));

// --- deck editing: the cards the deck can use without a penalty come first
watch(
  () => editedDeck.value?.id,
  id => {
    const { factionId } = builder.value;
    picked.factionIds = id && factionId ? [factionId, FACTION_IDS.NEUTRAL] : [];
    filters.clearDetails();
    isMissing.value = false;
  },
  // the shop opens a deck before this page exists
  { immediate: true }
);
const showLocations = () => {
  filters.clearDetails();
  picked.kinds = [CARD_KINDS.LOCATION];
};

// --- the list of decks
const deckSearch = ref('');
const shownDecks = computed(() => {
  const query = deckSearch.value.trim().toLowerCase();
  return decks.value
    .map((deck, index) => ({ deck, index }))
    .filter(({ deck }) => deck.name.toLowerCase().includes(query));
});
const deckList = useTemplateRef('deckList');
// also when the list comes back after the editor
watch(deckList, list => {
  list
    ?.querySelector('.is-selected')
    ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
});
const isChoosingFaction = ref(false);
const startDeck = (id: (typeof DECK_FACTIONS)[number]['id']) => {
  isChoosingFaction.value = false;
  collection.createDeck(id);
  playSound('sfx_unit_deploy');
};

const add = async (card: PoolCard, tile: HTMLElement) => {
  const reason = collection.refusal(card, isFoil.value);
  if (reason) {
    playSound('cancel-interaction-low');
    toast(reason);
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
  collection.addToDeck(card, isFoil.value);
  await nextTick();
  fly(card, tile);
};
/** a copy of the card shrinks into its row of the deck */
const fly = (card: PoolCard, tile: HTMLElement) => {
  const row = document.querySelector(
    `[data-card="${card.id}${isFoil.value ? '-foil' : ''}"]`
  );
  const list = document.querySelector('#proto-deck-list, .deck-editor');
  if (isMotionReduced.value || !list || !tile.firstElementChild) return;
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
  document.querySelector('.proto')!.append(ghost);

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
        colors: ['#ffffff', editedDeck.value?.accent ?? '#ffffff'],
        count: 18,
        power: 0.7
      })
    );
};

const onCard = (card: PoolCard, event: MouseEvent) => {
  // a card that isn't owned can only be crafted
  if (isEditing.value && ownedCopies(card, isFoil.value) > 0) {
    void add(card, event.currentTarget as HTMLElement);
  } else inspect(card, isFoil.value);
};

const isSpent = (card: CardBlueprint) =>
  isEditing.value && copiesInDeck(card) >= maxCopies(card);

onBeforeUnmount(() => {
  inspected.value = null;
});
</script>

<template>
  <main class="collection" :class="{ 'is-customizing': collection.look.value }">
    <div class="filters" data-in>
      <button
        v-for="faction in crests"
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
          v-for="item in toggles"
          :key="item.label"
          :aria-pressed="item.isOn.value"
          @click="item.toggle()"
        >
          {{ item.label }}
        </button>
      </div>
      <input
        v-model="search"
        type="search"
        placeholder="Search a card"
        aria-label="Search a card"
      />
      <span class="count">{{ cards.length }} cards</span>
      <CardFilterDetails
        v-if="areDetailsShown"
        :filters="filters"
        class="filter-details"
      />
    </div>

    <ul
      :key="gridKey"
      class="grid scroll"
      :style="{ '--pixel-scale': cardScale }"
    >
      <li
        v-for="(card, index) in cards"
        :key="card.id"
        :style="{ '--i': Math.min(index, 18) }"
      >
        <CardTile
          :card="card"
          :is-foil="isFoil"
          :skin-id="(isEditing && builder.deck.cardSkinId) || undefined"
          :foil-effect-id="
            isEditing
              ? builder.getCardFoilEffectId(cardId(card.id, true))
              : null
          "
          :deck-faction-id="isEditing ? builder.factionId : null"
          :is-missing="ownedCopies(card, isFoil) === 0"
          :is-spent="isSpent(card)"
          @click="onCard(card, $event)"
          @contextmenu.prevent="inspect(card, isFoil)"
        />
        <p class="caption">
          <template v-if="ownedCopies(card, isFoil) === 0">
            Craft for
            <img :src="assets['icons/currency-shard'].path" alt="shards" />
            {{ craftCost(card, isFoil) }}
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
            <button class="details" @click="inspect(card, isFoil)">
              Details
            </button>
          </template>
          <template v-else>{{ ownedCopies(card, isFoil) }} owned</template>
        </p>
      </li>
      <li v-if="!cards.length" class="empty">
        No card matches. Clear the search or a filter.
      </li>
    </ul>

    <aside data-in="right">
      <DeckEditor
        v-if="isEditing"
        :key="editedDeck?.id"
        @show-locations="showLocations"
      />
      <template v-else>
        <header class="decks-header">
          <h2>Your decks</h2>
          <button
            class="create"
            :aria-expanded="isChoosingFaction"
            @click="isChoosingFaction = !isChoosingFaction"
          >
            {{ isChoosingFaction ? 'Cancel' : 'New deck' }}
          </button>
        </header>
        <div v-if="isChoosingFaction" class="choice">
          <button
            v-for="faction in DECK_FACTIONS"
            :key="faction.id"
            class="crest"
            :aria-label="`New ${faction.name} deck`"
            :title="faction.name"
            @click="startDeck(faction.id)"
          >
            <img
              :src="assets[`ui/faction-crest-${faction.id.toLowerCase()}`].path"
              alt=""
            />
          </button>
        </div>
        <input
          v-else-if="decks.length > 6"
          v-model="deckSearch"
          class="deck-search"
          type="search"
          placeholder="Search a deck"
          aria-label="Search a deck"
        />
        <ul ref="deckList" class="decks scroll">
          <li
            v-for="{ deck, index } in shownDecks"
            :key="deck.id"
            :class="{ 'is-selected': deckIndex === index }"
            :style="{ '--accent': deck.accent }"
          >
            <i class="px-frame px-cut" />
            <button
              class="select"
              :aria-pressed="deckIndex === index"
              @click="selectDeck(index)"
            >
              <span class="portrait">
                <PixelSprite :id="deck.champion" :size="1.65" />
              </span>
              <span>
                <strong>{{ deck.name }}</strong>
                <small>
                  {{
                    deck.missing
                      ? 'Unfinished'
                      : deckIndex === index
                        ? 'Plays next'
                        : deck.faction
                  }}
                </small>
              </span>
            </button>
            <button
              class="edit is-look"
              :aria-label="`Customize the look of ${deck.name}`"
              title="Customize look"
              @click="collection.openLook(deck.id)"
            >
              <span class="i-mdi-brush" />
            </button>
            <button
              class="edit"
              :aria-label="`Edit ${deck.name}`"
              @click="collection.editDeck(deck.id)"
            >
              Edit
            </button>
          </li>
          <li v-if="!shownDecks.length" class="no-deck">No deck matches.</li>
        </ul>
      </template>
    </aside>

    <Transition name="inspector">
      <CardInspector
        v-if="inspected"
        :key="inspected.card.id"
        :card="inspected.card"
        :is-foil="inspected.isFoil"
        @close="inspected = null"
      />
    </Transition>
    <Transition name="inspector">
      <DeckLook
        v-if="collection.look.value"
        v-bind="collection.look.value"
        @close="collection.closeLook()"
      />
    </Transition>
  </main>
</template>

<style scoped lang="postcss">
.collection {
  display: grid;
  grid-template-columns: 1fr 27rem;
  grid-template-rows: auto 1fr;
  column-gap: 2.5rem;
  padding: 7rem 3rem 0;
  /* the look of a deck covers the Play button */
  &.is-customizing {
    z-index: 25;
  }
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
input {
  width: 14rem;
  min-width: 0;
  margin-left: auto;
  padding: 0.7rem 1rem;
  font-size: 1.1rem;
  color: var(--bone);
  background: rgb(from var(--ink) r g b / 0.65);
  border: 0.1rem solid var(--line);
  &::placeholder {
    color: var(--mute);
  }
}
.count {
  min-width: 5.6rem;
  white-space: nowrap;
  text-align: right;
  font-size: 1.1rem;
  color: var(--mute);
  font-variant-numeric: tabular-nums;
}

.grid {
  grid-row: 2;
  display: grid;
  /* as many columns as fit */
  grid-template-columns: repeat(
    auto-fill,
    minmax(calc(var(--card-v3-width) * var(--pixel-scale)), 1fr)
  );
  justify-items: center;
  align-content: start;
  gap: 1.2rem 1rem;
  min-height: 0;
  padding: 1.6rem 0.5rem 6rem;
  list-style: none;
  mask: linear-gradient(#0000, #000 1.6rem calc(100% - 5rem), #0000);
  > li {
    animation: deal 0.6s var(--spring) backwards;
    animation-delay: calc(var(--i) * 22ms + 60ms);
    &:hover {
      z-index: 1;
    }
  }
  .empty {
    grid-column: 1 / -1;
    padding-top: 6rem;
    font-size: 1.3rem;
    color: var(--mute);
  }
}
@keyframes deal {
  from {
    opacity: 0;
    transform: translateY(5rem) rotate(4deg) scale(0.85);
  }
}
.caption {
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

aside {
  grid-row: 1 / 3;
  grid-column: 2;
  h2 {
    font-size: 2.2rem;
    line-height: 3.7rem;
  }
}
.decks {
  position: relative;
  display: grid;
  gap: 0.6rem;
  max-height: calc(100dvh - 28rem);
  /* room for the selected deck, which sticks out */
  margin-left: -1.5rem;
  padding: 1rem 0 0.5rem 1.5rem;
  list-style: none;
  > li:not(.no-deck) {
    --frame-line: rgb(from var(--line) r g b / 0.5);
    position: relative;
    isolation: isolate;
    display: flex;
    height: 5.8rem;
    transition: translate 0.45s var(--spring);
    &:hover {
      --frame-line: linear-gradient(var(--gold), var(--bronze));
      translate: -0.4rem;
    }
    &.is-selected {
      --frame-line: var(--accent);
      --frame-fill: linear-gradient(
        90deg,
        color-mix(in srgb, var(--accent) 32%, var(--surface)),
        var(--surface) 75%
      );
      translate: -1.25rem;
    }
  }
  .select {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  strong {
    display: block;
    font: 700 1.65rem/1.1 var(--display);
  }
  small {
    font-size: 1.05rem;
    display: block;
    color: var(--accent);
    &::first-letter {
      text-transform: uppercase;
    }
  }
}
.edit {
  flex: none;
  padding-inline: 1rem 1.3rem;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--gold);
  text-decoration: underline;
  text-underline-offset: 0.3em;
  &:hover {
    color: white;
  }
}
.is-look {
  display: grid;
  place-items: center;
  padding-inline: 0.6rem 0;
  font-size: 1.5rem;
}
.no-deck {
  padding: 1rem 0;
  font-size: 1.15rem;
  color: var(--mute);
}
.decks-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.create {
  padding: 0.6rem 1.1rem;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--ink);
  background: var(--gold);
  transition: scale 0.4s var(--spring);
  &:hover {
    scale: 1.05;
  }
  &[aria-expanded='true'] {
    color: var(--bone);
    background: var(--raised);
  }
}
.choice {
  height: 3.8rem;
  margin-top: 0.4rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  .crest {
    opacity: 1;
    animation: proto-in 0.5s var(--spring) backwards;
  }
}
.deck-search {
  width: 100%;
  height: 3.2rem;
  margin: 0.7rem 0 0.3rem;
}
.portrait {
  position: relative;
  flex: none;
  width: 7rem;
  height: 5.8rem;
  > * {
    left: 50%;
    bottom: 0.9rem;
  }
}

.inspector-enter-active,
.inspector-leave-active {
  transition: opacity 0.2s;
}
.inspector-enter-from,
.inspector-leave-to {
  opacity: 0;
}

.is-compact .decks {
  gap: 0.4rem;
  max-height: calc(100dvh - 28.5rem);
  padding-top: 0;
  > li {
    height: 4.4rem;
  }
  .portrait {
    height: 4.4rem;
    > * {
      scale: 0.8;
      bottom: 0.5rem;
    }
  }
}
</style>
