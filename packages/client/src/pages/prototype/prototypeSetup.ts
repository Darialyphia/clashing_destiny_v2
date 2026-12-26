import type { Ref } from 'vue';
import { useLocalStorage } from '@vueuse/core';
import type { Deck } from './prototypeCollection';

/** 0 is on the left, 1 on the right */
export type Side = 0 | 1;
export type TurnOrder = 'first' | 'second' | 'random';

type Options = {
  decks: Ref<Deck[]>;
  /** the deck Play starts with: it fights on the left */
  deck: Ref<Deck>;
  chooseDeck: (id: string) => void;
};

/** The two decks of a game that needs no other player, and who starts it. */
export const createSetup = ({ decks, deck, chooseDeck }: Options) => {
  const readyDecks = computed(() => decks.value.filter(deck => !deck.missing));
  const rivalId = useLocalStorage('prototype-rival-deck', '');
  const rival = computed(
    () =>
      readyDecks.value.find(({ id }) => id === rivalId.value) ??
      readyDecks.value.find(({ faction }) => faction !== deck.value.faction) ??
      deck.value
  );
  const picked = computed<[Deck, Deck]>(() => [deck.value, rival.value]);
  const isReady = computed(() => picked.value.every(deck => !deck.missing));

  /** the side the next deck is for */
  const side = ref<Side>(0);
  const visit = (first: Side) => {
    side.value = first;
    // the deck found for the right side doesn't change with the one on the left
    rivalId.value = rival.value.id;
  };
  const pick = ({ id }: Deck) => {
    if (side.value === 0) chooseDeck(id);
    else rivalId.value = id;
    side.value = side.value === 0 ? 1 : 0;
  };

  const turnOrder = useLocalStorage<TurnOrder>(
    'prototype-turn-order',
    'random'
  );
  const drawStarter = (order: TurnOrder): Side => {
    if (order === 'random') return Math.random() < 0.5 ? 0 : 1;
    return order === 'first' ? 0 : 1;
  };

  return { picked, isReady, side, visit, pick, turnOrder, drawStarter };
};
