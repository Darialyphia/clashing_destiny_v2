<script setup lang="ts">
import { sumBy } from 'lodash-es';
import {
  DECK_FACTION_IDS,
  FACTIONS,
  type DeckFactionId
} from '@game/engine/src/card/factions/factions';
import { assets } from '@/assets';
import { decodeDeckCode, resolveDeckImport } from '@/card/deck-code';
import PixelSprite from '@/client-v2/components/PixelSprite.vue';
import { usePlay } from '@/client-v2/composables/usePlay';
import { useStage } from '@/client-v2/composables/useStage';
import { ALL_CARDS, COLLECTABLE_CARDS } from './card-pool';
import { useCollection } from './useCollection';

/** The decks of the player: one is picked to play, any can be changed. */
const { playSound } = useStage();
const { decks, areDecksLoading, deck: playedDeck, chooseDeck } = usePlay();
const {
  ownedCards,
  editDeck,
  openLook,
  startDeck,
  createDeck,
  isCreating,
  isDeleting
} = useCollection();

const search = ref('');
const shownDecks = computed(() => {
  const query = search.value.trim().toLowerCase();
  return decks.value.filter(({ name }) => name.toLowerCase().includes(query));
});
const list = useTemplateRef('list');
// also when the list comes back after the editor
watch(list, el => {
  el?.querySelector('.is-selected')?.scrollIntoView({
    block: 'nearest',
    behavior: 'instant'
  });
});

// --- a new deck starts from a faction, or from the code of another one
const adding = ref<'faction' | 'code' | null>(null);
const toggle = (way: 'faction' | 'code') => {
  adding.value = adding.value === way ? null : way;
  code.value = '';
};
const factionIds = DECK_FACTION_IDS.filter(id =>
  COLLECTABLE_CARDS.some(card => card.factionId === id)
);
const start = async (id: DeckFactionId) => {
  if (await startDeck(id)) playSound('sfx_unit_deploy');
};

const code = ref('');
const decoded = computed(() => decodeDeckCode(code.value.trim()));
const found = computed(() =>
  decoded.value && ownedCards.value
    ? resolveDeckImport(decoded.value, ownedCards.value, ALL_CARDS)
    : null
);
const codeError = computed(() => {
  if (!code.value.trim()) return null;
  if (!decoded.value) return 'This deck code is not valid.';
  if (found.value && !found.value.factionId) {
    return 'The faction of this deck could not be found.';
  }
  return null;
});
const importDeck = async () => {
  if (!found.value?.factionId || isCreating.value) return;
  const { name, factionId, cards } = found.value;
  if (await createDeck({ name, factionId, cards })) {
    playSound('sfx_unit_deploy');
  }
};
</script>

<template>
  <div class="deck-list">
    <header>
      <h2>Your decks</h2>
      <button
        class="create is-second"
        :aria-expanded="adding === 'code'"
        @click="toggle('code')"
      >
        {{ adding === 'code' ? 'Cancel' : 'Import' }}
      </button>
      <button
        class="create"
        :aria-expanded="adding === 'faction'"
        @click="toggle('faction')"
      >
        {{ adding === 'faction' ? 'Cancel' : 'New deck' }}
      </button>
    </header>

    <div v-if="adding === 'faction'" class="choice">
      <button
        v-for="id in factionIds"
        :key="id"
        :aria-label="`New ${FACTIONS[id].name} deck`"
        :title="FACTIONS[id].name"
        :disabled="isCreating"
        @click="start(id)"
      >
        <img
          :src="assets[`ui/faction-crest-${id.toLowerCase()}`].path"
          alt=""
        />
      </button>
    </div>
    <form
      v-else-if="adding === 'code'"
      class="import"
      @submit.prevent="importDeck"
    >
      <input
        v-model="code"
        class="field"
        placeholder="Paste a deck code"
        aria-label="Deck code"
        autocomplete="off"
        spellcheck="false"
        :aria-invalid="!!codeError"
      />
      <p v-if="codeError" class="error" role="alert">{{ codeError }}</p>
      <template v-else-if="found?.factionId">
        <p class="found">
          <img
            :src="
              assets[`ui/faction-crest-${found.factionId.toLowerCase()}`].path
            "
            alt=""
          />
          <span>
            <strong>{{ found.name }}</strong>
            <small>
              {{ FACTIONS[found.factionId].name }}, {{ found.size }} cards
            </small>
          </span>
          <button class="btn is-main px-cut" :disabled="isCreating">
            Import
          </button>
        </p>
        <details v-if="found.missing.length">
          <summary>
            You don’t own {{ sumBy(found.missing, 'copies') }} of them: they
            will be left out
          </summary>
          <ul class="scroll">
            <li v-for="card in found.missing" :key="card.blueprint.id">
              {{ card.copies }}× {{ card.blueprint.name }}
            </li>
          </ul>
        </details>
      </template>
    </form>
    <input
      v-else-if="decks.length > 6"
      v-model="search"
      class="field deck-search"
      type="search"
      placeholder="Search a deck"
      aria-label="Search a deck"
    />

    <p v-if="areDecksLoading" class="note">Loading your decks…</p>
    <p v-else-if="!decks.length" class="note">
      You don’t have a deck yet. Start one with “New deck”.
    </p>
    <ul v-else ref="list" class="decks scroll">
      <li
        v-for="deck in shownDecks"
        :key="deck.id"
        :class="{ 'is-selected': deck.id === playedDeck?.id }"
        :style="{ '--accent': deck.accent }"
      >
        <i class="px-frame px-cut" />
        <button
          class="select"
          :aria-pressed="deck.id === playedDeck?.id"
          @click="chooseDeck(deck.id)"
        >
          <span class="portrait">
            <PixelSprite :id="deck.champion" :size="1.65" />
          </span>
          <span class="name">
            <strong>{{ deck.name }}</strong>
            <small>
              {{
                deck.problem
                  ? 'Unfinished'
                  : deck.id === playedDeck?.id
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
          :disabled="isDeleting"
          @click="openLook(deck.id)"
        >
          <span class="i-mdi-brush" />
        </button>
        <button
          class="edit"
          :aria-label="`Edit ${deck.name}`"
          :disabled="isDeleting"
          @click="editDeck(deck.id)"
        >
          Edit
        </button>
      </li>
      <li v-if="!shownDecks.length" class="note">No deck matches.</li>
    </ul>
  </div>
</template>

<style scoped lang="postcss">
.deck-list {
  display: flex;
  flex-direction: column;
  /* down to Play */
  height: calc(100dvh - 18.5rem);
}
header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  h2 {
    margin-right: auto;
    font-size: 2.2rem;
    line-height: 3.7rem;
  }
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
  &:is(.is-second, [aria-expanded='true']) {
    color: var(--bone);
    background: var(--raised);
  }
}
.choice {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 3.8rem;
  margin-top: 0.4rem;
  button {
    padding: 0.35rem;
    animation: v2-in 0.5s var(--spring) backwards;
    transition: scale 0.45s var(--spring);
    &:not(:disabled):hover {
      scale: 1.12;
    }
  }
  img {
    height: 3rem;
  }
}
.deck-search {
  flex: none;
  height: 3.2rem;
  margin: 0.7rem 0 0.3rem;
  font-size: 1.1rem;
}
.import {
  display: grid;
  gap: 0.7rem;
  margin: 0.7rem 0 0.5rem;
  font-size: 1.1rem;
  .error {
    color: #ff9a8c;
  }
  .found {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    img {
      height: 2.8rem;
    }
    > span {
      flex: 1;
      min-width: 0;
    }
    strong {
      display: block;
      font: 700 1.5rem/1.1 var(--display);
      overflow-wrap: anywhere;
    }
    small {
      font-size: 1.05rem;
      color: var(--soft);
    }
  }
  details {
    color: #ffc58a;
  }
  ul {
    max-height: 9rem;
    padding: 0.5rem 0 0 1rem;
    color: var(--soft);
    list-style: none;
  }
}
.note {
  padding: 1rem 0;
  font-size: 1.15rem;
  color: var(--mute);
}

.decks {
  flex: 0 1 auto;
  min-height: 0;
  position: relative;
  display: grid;
  gap: 0.6rem;
  /* room for the selected deck, which sticks out */
  margin-left: -1.5rem;
  padding: 1rem 0 0.5rem 1.5rem;
  list-style: none;
  > li:not(.note) {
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
}
.select {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.4rem;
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
.name {
  min-width: 0;
  strong {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    font: 700 1.65rem/1.1 var(--display);
  }
  small {
    display: block;
    font-size: 1.05rem;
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

.is-compact .decks {
  gap: 0.4rem;
  padding-top: 0;
  > li:not(.note) {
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
