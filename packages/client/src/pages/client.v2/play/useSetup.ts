import { useLocalStorage } from '@vueuse/core';
import { usePlay, type Deck } from '@/client-v2/composables/usePlay';

/** 0 is on the left, 1 on the right */
export type Side = 0 | 1;
export type TurnOrder = 'first' | 'second' | 'random';

/** The two decks of a game that needs no other player, and who starts it. Needs a deck that can be played. */
export const useSetup = () => {
  const { decks, deck, chooseDeck } = usePlay();

  const readyDecks = computed(() => decks.value.filter(deck => !deck.problem));
  // the deck Play starts with fights on the left
  const own = computed(() => deck.value ?? readyDecks.value[0]);
  const rivalId = useLocalStorage('play-rival-deck', '');
  const rival = computed(
    () =>
      readyDecks.value.find(({ id }) => id === rivalId.value) ??
      readyDecks.value.find(({ faction }) => faction !== own.value.faction) ??
      readyDecks.value[0]
  );
  const picked = computed<[Deck, Deck]>(() => [own.value, rival.value]);
  const isReady = computed(() => picked.value.every(deck => !deck.problem));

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

  const turnOrder = useLocalStorage<TurnOrder>('play-turn-order', 'random');

  return { picked, isReady, side, visit, pick, turnOrder };
};
