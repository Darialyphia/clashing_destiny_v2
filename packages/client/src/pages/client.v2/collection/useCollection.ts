import type { InjectionKey } from 'vue';
import { useEventListener, watchDebounced } from '@vueuse/core';
import { keyBy } from 'lodash-es';
import { api, type CardId, type DeckId } from '@game/api';
import { MIN_COPIES_OWNED_TO_ALLOW_FOIL_UPGRADE } from '@game/api/src/convex/card/card.constants';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import {
  FACTIONS,
  type DeckFactionId
} from '@game/engine/src/card/factions/factions';
import { StandardDeckValidator } from '@game/engine/src/card/validators/standard.validator';
import { defaultConfig } from '@game/engine/src/config';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import {
  useCreateDeck,
  useDeleteDeck,
  useUpdateDeck,
  type UserDeck
} from '@/card/composables/useDecks';
import {
  DeckBuilderViewModel,
  type DeckBuilderCardMeta,
  type DeckBuilderDeck
} from '@/card/deck-builder.model';
import type { DeckImport } from '@/card/deck-code';
import {
  describeDeck,
  usePlay,
  type Deck
} from '@/client-v2/composables/usePlay';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { useToast } from '@/ui/composables/useToast';
import { ALL_CARDS, maxCopies } from './card-pool';

export type LookTab = 'cover' | 'skin' | 'board' | 'foil';

export const MAIN_DECK_SIZE = defaultConfig.MAX_MAIN_DECK_SIZE;
export const LOCATION_COUNT = defaultConfig.MAX_LOCATION_CARDS;
const SAVE_DELAY = 700;

const cardPool = keyBy(ALL_CARDS, 'id');
const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

const toBuilderDeck = (deck: UserDeck): DeckBuilderDeck => ({
  id: deck.id,
  name: deck.name,
  factionId: deck.factionId,
  foilEffectId: deck.foilEffectId,
  coverBlueprintId: deck.coverBlueprintId,
  cardSkinId: deck.cardSkinId,
  boardSkinId: deck.boardSkinId,
  isEqual: (first, second) => first.meta.cardId === second.meta.cardId,
  cards: deck.cards
    .filter(({ blueprintId }) => cardPool[blueprintId])
    .map(({ blueprintId, copies, cardId, isFoil, foilEffectId }) => ({
      blueprintId,
      copies,
      meta: { cardId, isFoil, foilEffectId }
    }))
});

/** The cards the player owns, and the deck they are changing: every change is saved by itself. */
const createCollection = () => {
  const { decks, areDecksLoading } = usePlay();
  const { add: addToast } = useToast();
  const route = useRoute();
  const router = useRouter();

  // --- the cards
  const {
    data: ownedCards,
    isLoading: areCardsLoading,
    error: cardsError
  } = useAuthedQuery(api.cards.myCollection, {});
  const versionKey = (blueprintId: string, isFoil: boolean) =>
    `${blueprintId}/${isFoil}`;
  const ownedByVersion = computed(
    () =>
      new Map(
        (ownedCards.value ?? []).map(card => [
          versionKey(card.blueprintId, card.isFoil),
          card
        ])
      )
  );
  /** the regular and the foil version of a card are separate cards of the collection */
  const findOwned = (card: CardBlueprint, isFoil: boolean) =>
    ownedByVersion.value.get(versionKey(card.id, isFoil));
  const ownedCopies = (card: CardBlueprint, isFoil: boolean) =>
    findOwned(card, isFoil)?.copiesOwned ?? 0;

  // --- the deck being edited: in the url, so that the back button leaves it
  const editedId = ref<DeckId | null>(null);
  watch(
    () => [route.name, route.query.deck] as const,
    ([name, deck]) => {
      // the page is still shown while the next one comes in
      if (name !== 'ClientV2Collection') return;
      editedId.value = (deck as DeckId | undefined) || null;
    },
    { immediate: true }
  );
  const isEditing = computed(() => editedId.value !== null);
  const editDeck = (id: DeckId) =>
    router.push({ name: 'ClientV2Collection', query: { deck: id } });
  const stopEditing = () => router.push({ name: 'ClientV2Collection' });

  // --- the look of a deck: on its own, or on top of the editor
  const look = ref<{
    tab: LookTab;
    deckId: DeckId;
    /** the foil card whose effect is being chosen, null for the deck's own look */
    cardId: string | null;
  } | null>(null);
  const openLook = (
    deckId: DeckId,
    cardId: string | null = null,
    tab: LookTab = cardId ? 'foil' : 'cover'
  ) => {
    look.value = { deckId, cardId, tab };
  };
  const closeLook = () => {
    look.value = null;
  };
  watch(editedId, closeLook);

  // --- the changes to a deck
  const validator = new StandardDeckValidator<DeckBuilderCardMeta>({
    cardPool
  });
  const builder = ref(
    new DeckBuilderViewModel(ALL_CARDS, validator)
  ) as Ref<DeckBuilderViewModel>;
  const loadedDeck = shallowRef<UserDeck | null>(null);

  const getUpdate = (deckId: DeckId) => {
    const { deck } = builder.value;
    return {
      deckId,
      name: deck.name,
      foilEffectId: deck.foilEffectId ?? undefined,
      coverBlueprintId: deck.coverBlueprintId ?? undefined,
      cardSkinId: deck.cardSkinId ?? undefined,
      boardSkinId: deck.boardSkinId ?? undefined,
      cards: deck.cards.map(({ copies, meta }) => ({
        cardId: meta.cardId,
        copies,
        foilEffectId: meta.foilEffectId ?? undefined
      }))
    };
  };
  const currentState = computed(() =>
    loadedDeck.value ? JSON.stringify(getUpdate(loadedDeck.value.id)) : ''
  );
  const openedState = ref('');
  let savedState = '';

  const { mutate: updateDeck } = useUpdateDeck();
  const save = async () => {
    if (!loadedDeck.value || currentState.value === savedState) return;
    const state = currentState.value;
    const previous = savedState;
    savedState = state;
    const update = getUpdate(loadedDeck.value.id);
    if (await updateDeck(update)) return;
    // so that the next change saves this one too
    if (savedState === state) savedState = previous;
    addToast({
      title: `${update.name || 'Your deck'} could not be saved`,
      description:
        'Your last changes are not kept yet: change it again to retry.',
      variant: 'error',
      key: 'deck-not-saved'
    });
  };
  watchDebounced(currentState, save, { debounce: SAVE_DELAY });
  useEventListener(window, 'pagehide', () => void save());
  onBeforeUnmount(() => void save());

  const load = (deck: UserDeck | null) => {
    loadedDeck.value = deck;
    if (deck) builder.value.loadDeck(toBuilderDeck(deck));
    else builder.value.reset();
    savedState = openedState.value = currentState.value;
  };
  const wantedDeck = computed(() => {
    const id = look.value?.deckId ?? editedId.value;
    return decks.value.find(deck => deck.id === id)?.source ?? null;
  });
  watch(
    () => wantedDeck.value?.id,
    () => {
      void save();
      load(wantedDeck.value);
    },
    { immediate: true }
  );
  const hasChanges = computed(() => currentState.value !== openedState.value);
  /** back to how the deck was when it was opened */
  const undoChanges = () => {
    if (loadedDeck.value) {
      builder.value.loadDeck(toBuilderDeck(loadedDeck.value));
    }
  };

  const deckCount = computed(() => {
    const count = { main: 0, locations: 0 };
    for (const { blueprintId, copies } of builder.value.deck.cards) {
      const isLocation = cardPool[blueprintId].kind === CARD_KINDS.LOCATION;
      count[isLocation ? 'locations' : 'main'] += copies;
    }
    return count;
  });
  /** what keeps the deck from being played */
  const problem = computed(() => {
    const validation = builder.value.getErrors();
    if (validation.result === 'success') return null;
    const cardsLeft = MAIN_DECK_SIZE - deckCount.value.main;
    const locationsLeft = LOCATION_COUNT - deckCount.value.locations;
    const missing = [
      cardsLeft > 0 && plural(cardsLeft, 'more card'),
      locationsLeft > 0 && plural(locationsLeft, 'more location')
    ].filter(Boolean);
    if (missing.length) return `Needs ${missing.join(' and ')}`;
    const extra = [
      cardsLeft < 0 && plural(-cardsLeft, 'card'),
      locationsLeft < 0 && plural(-locationsLeft, 'location')
    ].filter(Boolean);
    if (extra.length) return `Has ${extra.join(' and ')} too many`;
    return validation.violations[0]?.reason ?? 'This deck is not finished.';
  });
  /** the deck with its changes, before they are saved */
  const openedDeck = computed<Omit<Deck, 'source'> | null>(() => {
    if (!loadedDeck.value) return null;
    const { deck } = builder.value;
    return {
      ...describeDeck({
        ...loadedDeck.value,
        name: deck.name,
        coverBlueprintId: deck.coverBlueprintId ?? null,
        cardSkinId: deck.cardSkinId ?? null
      }),
      id: loadedDeck.value.id,
      problem: problem.value
    };
  });

  const copiesInDeck = (card: CardBlueprint) =>
    builder.value.deck.cards
      .filter(({ blueprintId }) => blueprintId === card.id)
      .reduce((total, { copies }) => total + copies, 0);
  /** why a card can't go in the deck, null when it can */
  const refusal = (card: CardBlueprint, isFoil: boolean) => {
    const most = maxCopies(card);
    if (copiesInDeck(card) >= most) {
      return most === 1
        ? 'A deck has 1 copy of a location at most'
        : `A deck has ${most} copies of a card at most`;
    }
    const owned = findOwned(card, isFoil);
    const used = owned ? (builder.value.getCardById(owned.id)?.copies ?? 0) : 0;
    if (!owned || owned.copiesOwned <= used) {
      return `You don’t own another ${isFoil ? 'foil ' : ''}copy`;
    }
    // the other cards can go over the size of the deck: some players trim it down afterwards
    return card.kind === CARD_KINDS.LOCATION &&
      deckCount.value.locations >= LOCATION_COUNT
      ? `The deck already has its ${LOCATION_COUNT} locations`
      : null;
  };
  const addToDeck = (card: CardBlueprint, isFoil: boolean) => {
    const owned = findOwned(card, isFoil);
    if (!owned) return;
    builder.value.addCard({
      blueprintId: card.id,
      meta: { isFoil, cardId: owned.id }
    });
  };

  // --- the copies the decks need can't be disenchanted from under them
  const deckUsing = (cardId: CardId | undefined) => {
    let user = { name: '', copies: 0 };
    for (const deck of decks.value) {
      const isOpened = deck.id === loadedDeck.value?.id;
      const copies = isOpened
        ? builder.value.getCardById(cardId ?? '')?.copies
        : deck.source.cards.find(card => card.cardId === cardId)?.copies;
      if (copies && copies > user.copies) user = { name: deck.name, copies };
    }
    return user;
  };
  const spareCopies = (card: CardBlueprint, isFoil: boolean) =>
    ownedCopies(card, isFoil) - deckUsing(findOwned(card, isFoil)?.id).copies;
  const canUpgradeToFoil = (card: CardBlueprint) =>
    ownedCopies(card, false) >= MIN_COPIES_OWNED_TO_ALLOW_FOIL_UPGRADE &&
    spareCopies(card, false) > 0;

  // --- making and deleting decks
  const { mutate: create, isLoading: isCreating } = useCreateDeck();
  const createDeck = async (deck: DeckImport) => {
    const created = await create(deck);
    if (created) {
      await editDeck(created.deckId);
      return true;
    }
    addToast({ title: 'Your deck could not be created', variant: 'error' });
    return false;
  };
  const startDeck = (factionId: DeckFactionId) =>
    createDeck({
      factionId,
      name: `New ${FACTIONS[factionId].name} deck`,
      cards: []
    });

  const { mutate: destroy, isLoading: isDeleting } = useDeleteDeck();
  const deleteDeck = async () => {
    const deck = loadedDeck.value;
    if (!deck) return;
    const { name } = builder.value.deck;
    // a change on its way would bring an error once the deck is gone
    savedState = currentState.value;
    if (await destroy({ deckId: deck.id })) {
      addToast({ title: `${name || 'Your deck'} was deleted` });
      await stopEditing();
      return;
    }
    addToast({ title: 'Your deck could not be deleted', variant: 'error' });
  };

  return {
    ownedCards,
    areCardsLoading,
    cardsError,
    findOwned,
    ownedCopies,
    decks,
    areDecksLoading,
    builder,
    isEditing,
    openedDeck,
    deckCount,
    editDeck,
    stopEditing,
    look,
    openLook,
    closeLook,
    hasChanges,
    undoChanges,
    copiesInDeck,
    refusal,
    addToDeck,
    deckUsing,
    spareCopies,
    canUpgradeToFoil,
    createDeck,
    startDeck,
    isCreating,
    deleteDeck,
    isDeleting
  };
};

export type Collection = ReturnType<typeof createCollection>;
const COLLECTION_KEY = Symbol(
  'client_v2_collection'
) as InjectionKey<Collection>;

export const provideCollection = () => {
  const collection = createCollection();
  provide(COLLECTION_KEY, collection);
  return collection;
};
export const useCollection = () => useSafeInject(COLLECTION_KEY);
