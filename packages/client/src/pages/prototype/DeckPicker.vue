<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core';
import { assets } from '@/assets';
import DeckBox from './DeckBox.vue';
import { usePrototype } from './usePrototype';

/** Every deck at once: the arrows of the dock are only quick with a few of them. */
const emit = defineEmits<{ close: [] }>();
const { collection, deckIndex, selectDeck, goTo, isCompact, playSound } =
  usePrototype();
const { decks } = collection;

const search = ref('');
const faction = ref<string | null>(null);
const factions = computed(() => [
  ...new Set(decks.value.map(deck => deck.faction))
]);
const shown = computed(() => {
  const query = search.value.trim().toLowerCase();
  return decks.value
    .map((deck, index) => ({ deck, index }))
    .filter(
      ({ deck }) =>
        (!faction.value || deck.faction === faction.value) &&
        deck.name.toLowerCase().includes(query)
    );
});

const pick = (index: number) => {
  selectDeck(index);
  playSound('valid-drop');
  emit('close');
};

const root = useTemplateRef('root');
onMounted(() => {
  const selected = root.value!.querySelector<HTMLElement>(
    '.decks [aria-pressed="true"]'
  );
  selected?.scrollIntoView({ block: 'nearest' });
});
// the dock toggles the picker itself
onClickOutside(root, () => emit('close'), { ignore: ['.dock .current'] });
onKeyStroke('Escape', event => {
  event.stopImmediatePropagation();
  emit('close');
});
</script>

<template>
  <div ref="root" class="deck-picker" role="dialog" aria-label="Choose a deck">
    <i class="px-frame px-cut" />
    <header>
      <h2>Your decks</h2>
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
    <ul class="decks scroll">
      <li
        v-for="({ deck, index }, position) in shown"
        :key="deck.id"
        :style="{ '--i': Math.min(position, 14) }"
      >
        <button
          :aria-pressed="index === deckIndex"
          :aria-label="deck.missing ? `${deck.name}, unfinished` : deck.name"
          @click="pick(index)"
        >
          <DeckBox :deck="deck" :size="isCompact ? 1.15 : 1.4" />
          <small v-if="deck.missing">Unfinished</small>
        </button>
      </li>
      <li v-if="!shown.length" class="empty">No deck matches.</li>
    </ul>
    <footer>
      <button @click="goTo('collection')">Manage your decks</button>
    </footer>
  </div>
</template>

<style scoped lang="postcss">
.deck-picker {
  position: absolute;
  right: 0;
  bottom: calc(100% + 0.9rem);
  width: 57rem;
  /* from the top bar to the deck above Play */
  max-height: calc(100dvh - 26.5rem);
  isolation: isolate;
  display: flex;
  flex-direction: column;
  transform-origin: 80% 100%;
  filter: drop-shadow(0 1.5rem 2rem rgb(from var(--ink) r g b / 0.8));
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
.decks {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(9.9rem, 1fr));
  justify-items: center;
  gap: 0.9rem 0.7rem;
  margin-right: 0.5rem;
  padding: 0.7rem 0.8rem 1rem 1.3rem;
  list-style: none;
  > li {
    animation: proto-in 0.45s var(--spring) backwards;
    animation-delay: calc(var(--i) * 14ms);
    --from: 0 1.6rem;
  }
  button {
    position: relative;
    display: block;
    transition:
      translate 0.45s var(--spring),
      filter 0.2s;
    &:hover {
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
}
footer {
  padding: 0.6rem 1.6rem 1.1rem;
  text-align: right;
  button {
    font-size: 1.1rem;
    color: var(--cyan);
    text-decoration: underline;
    text-underline-offset: 0.25em;
    &:hover {
      color: white;
    }
  }
}

.is-compact .decks {
  grid-template-columns: repeat(auto-fill, minmax(8.2rem, 1fr));
}
</style>
