import {
  provideCardList,
  type CardListContext
} from '@/card/composables/useCardList';
import {
  DeckBuilderViewModel,
  type DeckBuilderCardMeta
} from '@/card/deck-builder.model';
import type { DeckImport } from '@/card/deck-code';
import { StandardDeckValidator } from '@game/engine/src/card/validators/standard.validator';
import type { Ref, InjectionKey } from 'vue';
import { keyBy } from 'lodash-es';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  useCreateDeck,
  useDecks,
  useDeleteDeck,
  useUpdateDeck,
  type UserDeck
} from '@/card/composables/useDecks';
import { isDefined, type Nullable } from '@game/shared';
import { SHOP_CATEGORIES, type DeckId } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { useResponsive } from '@/shared/composables/useResponsive';
import { useRouteQuery } from '@vueuse/router';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import { useToast } from '@/ui/composables/useToast';
import type { DeckFactionId } from '@game/engine/src/card/factions/factions';
import {
  DEFAULT_CARD_SKIN,
  getCardSkin
} from '@game/engine/src/card/card-skins';

export type DeckChange = {
  type: 'added' | 'removed';
  cardId: string;
  blueprintId: string;
};

/** cards: browsing and crafting the collection, decks: listing and editing decks */
export type CollectionPageMode = 'cards' | 'decks';

export type CollectionContext = CardListContext & {
  mode: CollectionPageMode;
  viewMode: Ref<'expanded' | 'compact'>;
  isEditingDeck: Ref<boolean>;
  deckBuilder: Ref<DeckBuilderViewModel>;
  addCardToDeck: (card: {
    blueprintId: string;
    meta: DeckBuilderCardMeta;
  }) => void;
  removeCardFromDeck: (cardId: string) => void;
  /** the last change made by the player to the deck being edited */
  lastDeckChange: Ref<Nullable<DeckChange>>;
  playCardAddDeniedSound: () => void;
  decks: Ref<UserDeck[]>;
  createDeck: (factionId: DeckFactionId) => void;
  /** creates a deck from a deck code, then opens it */
  importDeck: (deck: DeckImport) => Promise<void>;
  isCreatingDeck: Ref<boolean>;
  editDeck: (id: DeckId) => void;
  stopEditingDeck: () => void;
  saveDeck: () => void;
  isSaving: Ref<boolean>;
  deleteDeck: () => void;
  isDeleting: Ref<boolean>;
  cardScale: Ref<[number]>;
  selectedCard: Ref<
    Nullable<{
      card: CardBlueprint;
      id: string;
      isFoil: boolean;
      copiesOwned: number;
    }>
  >;
  selectCard: (id: string) => void;
  unselectCard: () => void;
  deckEditorOptions: Ref<{ collapseFoil: boolean }>;
  /** the foil effect a card has in the deck being edited, null when none is */
  getFoilEffectId: (cardId: string) => string | null;
  /** the skin of the cards: the one of the deck being edited, the default one otherwise */
  cardSkinId: Ref<string>;
  /** the card of the deck the player is choosing a foil effect for */
  foilEffectCardId: Ref<Nullable<string>>;
  /** whether the player is choosing the sprite, foil effect and card skin of the deck being edited */
  isDeckCosmeticsOpened: Ref<boolean>;
  /** saves the deck being edited, then opens a category of cosmetics of the shop */
  goToCosmeticShop: (
    categoryId:
      | typeof SHOP_CATEGORIES.FOIL_EFFECTS.id
      | typeof SHOP_CATEGORIES.CARD_SKINS.id
  ) => Promise<void>;
};

export const CollectionInjectionKey = Symbol(
  'collection'
) as InjectionKey<CollectionContext>;

export const provideCollectionPage = (mode: CollectionPageMode) => {
  const {
    isLoading,
    cards,
    cardPool,
    hasKindFilter,
    toggleKindFilter,
    clearKindFilter,
    textFilter,
    hasRarityFilter,
    toggleRarityFilter,
    clearRarityFilter,
    hasFactionFilter,
    toggleFactionFilter,
    clearFactionFilter,
    manaCostFilter,
    includeUnowned,
    onlyUnowned,
    foilFilter,
    getUnownedId,
    deckFactionId
  } = provideCardList();

  const { data: decks, isLoading: isLoadingDecks } = useDecks();

  const deckBuilder = ref(
    new DeckBuilderViewModel(
      cardPool,
      new StandardDeckValidator({ cardPool: keyBy(cardPool, 'id') })
    )
  ) as Ref<DeckBuilderViewModel>;

  const lastDeckChange = shallowRef<Nullable<DeckChange>>(null);

  const selectedDeckId = useRouteQuery('deck') as Ref<Nullable<DeckId>>;

  const selectedDeck = computed(
    () => decks.value?.find(deck => deck.id === selectedDeckId.value) || null
  );
  watch(
    selectedDeck,
    newDeck => {
      // while editing a deck, Off-faction cards show their reduced Supply
      deckFactionId.value = newDeck?.factionId ?? null;
      lastDeckChange.value = null;

      if (!newDeck) {
        deckBuilder.value.reset();
        return;
      }
      deckBuilder.value.loadDeck({
        name: newDeck.name,
        id: newDeck.id,
        factionId: newDeck.factionId,
        foilEffectId: newDeck.foilEffectId,
        coverBlueprintId: newDeck.coverBlueprintId,
        cardSkinId: newDeck.cardSkinId,
        // only the new UI shows and changes it: it is there to be kept
        boardSkinId: newDeck.boardSkinId,
        isEqual(first, second) {
          return first.meta.cardId === second.meta.cardId;
        },
        cards: newDeck.cards.map(card => ({
          blueprintId: card.blueprintId,
          copies: card.copies,
          meta: {
            isFoil: card.isFoil,
            cardId: card.cardId,
            foilEffectId: card.foilEffectId
          }
        }))
      });
    },
    { immediate: true }
  );

  // sounds live here rather than in each CollectionCard so they're only instantiated once for the page
  const addCardSound = useSoundEffect('whoosh3', { rateVariance: 0.05 });
  const removeCardSound = useSoundEffect('whoosh2', {
    rateVariance: 0.05
  });
  const cardAddDeniedSound = useSoundEffect('cancel-interaction-low', {
    throttle: 150
  });
  const deckValidSound = useSoundEffect('valid-deck');

  const isDeckValid = () => deckBuilder.value.getErrors().result === 'success';

  // the deck valid sound is driven by the player's own changes rather than a watcher,
  // otherwise it would also play when loading an existing valid deck
  const changeDeck = (change: () => void) => {
    const wasValid = isDeckValid();
    change();
    if (!wasValid && isDeckValid()) {
      deckValidSound.value?.play();
    }
  };

  const isEditingDeck = computed(() => isDefined(selectedDeckId.value));
  const { mutate: createDeck, isLoading: isCreatingDeck } = useCreateDeck(
    ({ deckId }) => {
      selectedDeckId.value = deckId as DeckId;
      deckBuilder.value.reset();
    }
  );
  const { mutate: saveDeck, isLoading: isSavingDeck } = useUpdateDeck(() => {
    selectedDeckId.value = null;
    deckBuilder.value.reset();
  });

  const getDeckUpdate = (deckId: DeckId) => ({
    deckId,
    name: deckBuilder.value.deck.name,
    foilEffectId: deckBuilder.value.deck.foilEffectId ?? undefined,
    coverBlueprintId: deckBuilder.value.deck.coverBlueprintId ?? undefined,
    cardSkinId: deckBuilder.value.deck.cardSkinId ?? undefined,
    boardSkinId: deckBuilder.value.deck.boardSkinId ?? undefined,
    cards: deckBuilder.value.deck.cards.map(card => ({
      cardId: card.meta.cardId,
      copies: card.copies,
      foilEffectId: card.meta.foilEffectId ?? undefined
    }))
  });

  const router = useRouter();
  const { add: addToast } = useToast();
  const { mutate: saveDeckBeforeLeaving } = useUpdateDeck();
  const goToCosmeticShop: CollectionContext['goToCosmeticShop'] =
    async categoryId => {
      // leaving the page would drop the changes made to the deck
      if (
        selectedDeck.value &&
        !(await saveDeckBeforeLeaving(getDeckUpdate(selectedDeck.value.id)))
      ) {
        addToast({ title: 'Your deck could not be saved', variant: 'error' });
        return;
      }
      router.push({
        name: 'Shop',
        query: { category: categoryId, from: 'Decks' }
      });
    };

  const { mutate: deleteDeck, isLoading: isDeletingDeck } = useDeleteDeck(
    () => {
      selectedDeckId.value = null;
      deckBuilder.value.reset();
    }
  );

  const viewMode = ref<'expanded' | 'compact'>('expanded');

  const selectedCard = ref<
    Nullable<{
      card: CardBlueprint;
      id: string;
      isFoil: boolean;
      copiesOwned: number;
    }>
  >(null);

  watch(cards, cards => {
    if (selectedCard.value) {
      const updatedCard = cards.find(c => c.id === selectedCard.value!.id);
      if (updatedCard) {
        selectedCard.value = {
          card: cardPool.find(bp => bp.id === updatedCard.blueprintId)!,
          id: updatedCard.id,
          isFoil: updatedCard.isFoil,
          copiesOwned: updatedCard.copiesOwned
        };
      } else {
        selectedCard.value = null;
      }
    }
  });
  const selectCard = (id: string) => {
    const card = cards.value.find(c => c.id === id);

    if (!card) return;
    selectedCard.value = {
      card: cardPool.find(bp => bp.id === card.blueprintId)!,
      id: card.id,
      isFoil: card.isFoil,
      copiesOwned: card.copiesOwned
    };
  };

  const unselectCard = () => {
    selectedCard.value = null;
  };

  const { isSmallViewport } = useResponsive();

  const api: CollectionContext = {
    mode,
    selectedCard,
    selectCard,
    unselectCard,
    isLoading: computed(() => isLoading.value || isLoadingDecks.value),
    cards,
    includeUnowned,
    onlyUnowned,
    getUnownedId,
    foilFilter,
    cardPool,
    hasKindFilter,
    toggleKindFilter,
    clearKindFilter,
    hasRarityFilter,
    toggleRarityFilter,
    clearRarityFilter,
    hasFactionFilter,
    toggleFactionFilter,
    clearFactionFilter,
    manaCostFilter,
    textFilter,
    deckFactionId,
    viewMode,
    isEditingDeck,
    isSaving: isSavingDeck,
    isDeleting: isDeletingDeck,
    deckBuilder,
    addCardToDeck: card => {
      changeDeck(() => deckBuilder.value.addCard(card));
      lastDeckChange.value = {
        type: 'added',
        cardId: card.meta.cardId,
        blueprintId: card.blueprintId
      };
      addCardSound.value?.play();
    },
    removeCardFromDeck: cardId => {
      const card = deckBuilder.value.getCardById(cardId);
      if (!card) return;
      changeDeck(() => deckBuilder.value.removeCard(cardId));
      lastDeckChange.value = {
        type: 'removed',
        cardId,
        blueprintId: card.blueprintId
      };
      removeCardSound.value?.play();
    },
    lastDeckChange,
    playCardAddDeniedSound: () => {
      cardAddDeniedSound.value?.play();
    },
    decks,
    cardScale: ref([isSmallViewport ? 1 : 2]),
    createDeck: factionId => createDeck({ factionId }),
    importDeck: async ({ factionId, name, cards }) => {
      if (!(await createDeck({ factionId, name, cards }))) {
        addToast({
          title: 'Your deck could not be imported',
          variant: 'error'
        });
      }
    },
    isCreatingDeck,
    editDeck: id => {
      selectedDeckId.value = id;
    },
    stopEditingDeck: () => {
      selectedDeckId.value = null;
      deckBuilder.value.reset();
    },
    saveDeck: () => {
      if (!selectedDeck.value) return;
      saveDeck(getDeckUpdate(selectedDeck.value.id));
    },
    deleteDeck: () => {
      if (!selectedDeck.value) return;
      deleteDeck({ deckId: selectedDeck.value.id });
    },
    deckEditorOptions: ref({ collapseFoil: false }),
    getFoilEffectId: cardId =>
      isEditingDeck.value
        ? deckBuilder.value.getCardFoilEffectId(cardId)
        : null,
    cardSkinId: computed(() =>
      isEditingDeck.value
        ? getCardSkin(deckBuilder.value.deck.cardSkinId).id
        : DEFAULT_CARD_SKIN.id
    ),
    foilEffectCardId: ref(null),
    isDeckCosmeticsOpened: ref(false),
    goToCosmeticShop
  };

  provide(CollectionInjectionKey, api);
  return api;
};

export const useCollectionPage = () => useSafeInject(CollectionInjectionKey);
