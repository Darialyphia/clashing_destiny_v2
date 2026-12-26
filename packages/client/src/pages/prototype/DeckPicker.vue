<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core';
import DeckShelf from './DeckShelf.vue';
import type { Deck } from './prototypeCollection';
import { usePrototype } from './usePrototype';

/** Every deck at once: the arrows of the dock are only quick with a few of them. */
const emit = defineEmits<{ close: [] }>();
const { deck, chooseDeck, goTo, isCompact, playSound } = usePrototype();

const pick = ({ id }: Deck) => {
  chooseDeck(id);
  playSound('valid-drop');
  emit('close');
};

const root = useTemplateRef('root');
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
    <DeckShelf
      title="Your decks"
      :is-picked="({ id }) => id === deck.id"
      :size="isCompact ? 1.15 : 1.4"
      @pick="pick"
    />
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
</style>
