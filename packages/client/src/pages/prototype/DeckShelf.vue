<script setup lang="ts">
import { assets } from '@/assets';
import DeckBox from './DeckBox.vue';
import type { Deck } from './prototypeCollection';
import { usePrototype } from './usePrototype';

/** All the decks of the player, to search and choose from. */
const { isPicked, needsReady = false } = defineProps<{
  title: string;
  isPicked: (deck: Deck) => boolean;
  /** screen pixels per pixel of the art, on a 1080p screen */
  size: number;
  /** the unfinished decks can't be chosen */
  needsReady?: boolean;
}>();
const emit = defineEmits<{
  pick: [deck: Deck];
  /** the deck under the pointer or the focus */
  aim: [deck: Deck | null];
}>();
defineSlots<{
  /** a tile before the decks */
  first?: (props: { decks: Deck[] }) => unknown;
  /** over a deck */
  mark?: (props: { deck: Deck }) => unknown;
}>();

const { decks } = usePrototype().collection;
const search = ref('');
const faction = ref<string | null>(null);
const factions = computed(() => [
  ...new Set(decks.value.map(deck => deck.faction))
]);
const shown = computed(() => {
  const query = search.value.trim().toLowerCase();
  return decks.value.filter(
    deck =>
      (!faction.value || deck.faction === faction.value) &&
      deck.name.toLowerCase().includes(query)
  );
});

const list = useTemplateRef('list');
onMounted(() => {
  list.value
    ?.querySelector('[aria-pressed="true"]')
    ?.scrollIntoView({ block: 'nearest' });
});
</script>

<template>
  <div class="deck-shelf">
    <header>
      <h2>{{ title }}</h2>
      <div class="factions">
        <button
          v-for="id in factions"
          :key="id"
          :aria-label="id"
          :aria-pressed="faction === id"
          @click="faction = faction === id ? null : id"
        >
          <img :src="assets[`ui/faction-crest-${id}`].path" alt="" />
        </button>
      </div>
      <input
        v-model="search"
        type="search"
        placeholder="Search a deck"
        aria-label="Search a deck"
      />
    </header>
    <ul ref="list" class="scroll">
      <li v-if="$slots.first && shown.length" style="--i: 0">
        <slot name="first" :decks="shown" />
      </li>
      <li
        v-for="(deck, position) in shown"
        :key="deck.id"
        :style="{ '--i': Math.min(position, 14) }"
      >
        <button
          class="deck"
          :aria-pressed="isPicked(deck)"
          :disabled="needsReady && !!deck.missing"
          @click="emit('pick', deck)"
          @pointerenter="emit('aim', deck)"
          @pointerleave="emit('aim', null)"
          @focus="emit('aim', deck)"
          @blur="emit('aim', null)"
        >
          <DeckBox :deck="deck" :size="size" />
          <small v-if="deck.missing">Unfinished</small>
          <slot name="mark" :deck="deck" />
        </button>
      </li>
      <li v-if="!shown.length" class="empty">No deck matches.</li>
    </ul>
  </div>
</template>

<style scoped lang="postcss">
.deck-shelf {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
header {
  display: flex;
  align-items: center;
  gap: 1.2rem;
  padding: 1.2rem 1.6rem 0.8rem;
}
h2 {
  font-size: 2.2rem;
}
.factions {
  display: flex;
  gap: 0.2rem;
  margin-left: auto;
  button {
    padding: 0.25rem;
    opacity: 0.7;
    transition:
      scale 0.45s var(--spring),
      opacity 0.2s;
    &:hover {
      opacity: 1;
      scale: 1.12;
    }
    &[aria-pressed='true'] {
      opacity: 1;
      scale: 1.2;
      filter: drop-shadow(0 0 0.5rem var(--cyan));
    }
  }
  img {
    height: 2.5rem;
  }
}
input {
  width: 14rem;
  padding: 0.65rem 1rem;
  font-size: 1.1rem;
  color: var(--bone);
  background: var(--sunk);
  border: 0.1rem solid var(--line);
  &::placeholder {
    color: var(--mute);
  }
}
ul {
  flex: 1;
  min-height: 0;
  display: grid;
  /* a deck is 113 pixels wide */
  grid-template-columns: repeat(
    auto-fill,
    minmax(calc(v-bind(size) * 113 / 16 * 1rem), 1fr)
  );
  justify-items: center;
  align-content: start;
  gap: 0.9rem 0.7rem;
  margin-right: 0.5rem;
  padding: 0.7rem 0.8rem 1rem 1.3rem;
  list-style: none;
}
li {
  animation: proto-in 0.45s var(--spring) backwards;
  animation-delay: calc(var(--i) * 14ms);
  --from: 0 1.6rem;
}
.deck {
  position: relative;
  display: block;
  padding: 0;
  transition:
    translate 0.45s var(--spring),
    filter 0.2s;
  &:not(:disabled):hover {
    translate: 0 -0.4rem;
    filter: brightness(1.18);
  }
  &[aria-pressed='true'] {
    filter: drop-shadow(0 0 0.16rem var(--cyan))
      drop-shadow(0 0 0.7rem var(--cyan));
  }
}
small {
  position: absolute;
  left: 50%;
  top: 0.9rem;
  translate: -50%;
  padding: 0.15rem 0.6rem;
  font-size: 0.95rem;
  font-weight: 700;
  color: #ffc58a;
  background: var(--ink);
}
.empty {
  grid-column: 1 / -1;
  padding: 3rem;
  font-size: 1.2rem;
  color: var(--mute);
}

.is-compact {
  h2 {
    font-size: 1.9rem;
    white-space: nowrap;
  }
  input {
    width: 10rem;
  }
}
</style>
