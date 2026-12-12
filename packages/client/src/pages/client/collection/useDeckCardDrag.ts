import type { InjectionKey, Ref } from 'vue';
import type { CardId } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { Nullable } from '@game/shared';
import { useEventListener } from '@vueuse/core';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import type { CollectionContext } from './useCollectionPage';

const DRAG_THRESHOLD_PX = 8;

export type DeckCard = {
  blueprint: CardBlueprint;
  cardId: CardId;
  isFoil: boolean;
};

export type DragSource = 'collection' | 'deck';

// center and width, in viewport pixels
type Spot = { x: number; y: number; width: number };

export type CardFlight = {
  id: number;
  card: DeckCard;
  from: Spot;
  to: Spot;
};

type PendingDrag = {
  card: DeckCard;
  source: DragSource;
  element: HTMLElement;
  canDrag: boolean;
  startX: number;
  startY: number;
};

export type DeckCardDragContext = {
  /** the element cards are dropped on to be added, and out of to be removed */
  deckZone: Ref<HTMLElement | null>;
  dragged: Ref<Nullable<{ card: DeckCard; source: DragSource }>>;
  pointer: Ref<{ x: number; y: number }>;
  /** true when releasing the dragged card now would add it to / remove it from the deck */
  willDrop: Ref<boolean>;
  flights: Ref<CardFlight[]>;
  onPointerdown: (
    event: PointerEvent,
    options: {
      card: DeckCard;
      source: DragSource;
      element: Nullable<HTMLElement>;
      canDrag: boolean;
    }
  ) => void;
  /** adds a card to the deck and makes it fly from the element to its row in the deck list */
  addFromElement: (card: DeckCard, element: Nullable<HTMLElement>) => void;
  endFlight: (id: number) => void;
};

const DeckCardDragInjectionKey = Symbol(
  'deck-card-drag'
) as InjectionKey<DeckCardDragContext>;

const getSpot = (element: HTMLElement): Spot => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2, width };
};

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const provideDeckCardDrag = ({
  isEditingDeck,
  addCardToDeck,
  removeCardFromDeck,
  playCardAddDeniedSound
}: Pick<
  CollectionContext,
  | 'isEditingDeck'
  | 'addCardToDeck'
  | 'removeCardFromDeck'
  | 'playCardAddDeniedSound'
>) => {
  const deckZone = ref<HTMLElement | null>(null);
  const dragged: DeckCardDragContext['dragged'] = shallowRef(null);
  const pointer = ref({ x: 0, y: 0 });
  const isOverDeck = ref(false);
  const flights = shallowRef<CardFlight[]>([]);
  const dragStartSound = useSoundEffect('card-drag-start');

  let pending: PendingDrag | null = null;
  let nextFlightId = 0;

  const willDrop = computed(() => {
    if (!dragged.value) return false;
    return dragged.value.source === 'collection'
      ? isOverDeck.value
      : !isOverDeck.value;
  });

  const fly = (card: DeckCard, from: Spot, to: Spot) => {
    if (prefersReducedMotion()) return;
    flights.value = [...flights.value, { id: nextFlightId++, card, from, to }];
  };

  const addAndFly = async (card: DeckCard, from: Spot) => {
    addCardToDeck({
      blueprintId: card.blueprint.id,
      meta: { cardId: card.cardId, isFoil: card.isFoil }
    });
    await nextTick();

    // with "Collapse foils" on, the foil and regular versions share a single row
    const row =
      deckZone.value?.querySelector<HTMLElement>(
        `[data-deck-card-id="${CSS.escape(card.cardId)}"]`
      ) ??
      deckZone.value?.querySelector<HTMLElement>(
        `[data-deck-blueprint-id="${CSS.escape(card.blueprint.id)}"]`
      );
    if (!row) return;
    row.scrollIntoView({ block: 'nearest' });
    fly(card, from, {
      // a new row is still sliding in at this point, its list is not
      x: getSpot(row.parentElement!).x,
      y: getSpot(row).y,
      width: row.offsetHeight
    });
  };

  // the browser fires a click right after the pointerup that ends a drag:
  // without this, dropping a card back where it was would add / remove it
  const swallowNextClick = () => {
    const onClick = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('click', onClick, { capture: true, once: true });
    setTimeout(() => {
      window.removeEventListener('click', onClick, { capture: true });
    }, 0);
  };

  // when a drag is cancelled with the keyboard, the button is still pressed
  const swallowClickAfterRelease = () => {
    window.addEventListener('pointerup', swallowNextClick, {
      capture: true,
      once: true
    });
  };

  const updatePointer = (e: PointerEvent) => {
    pointer.value = { x: e.clientX, y: e.clientY };
    const rect = deckZone.value?.getBoundingClientRect();
    isOverDeck.value =
      !!rect &&
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
  };

  const getDraggedSpot = (): Spot => {
    const ghost = document.getElementById('dragged-deck-card');
    return {
      ...pointer.value,
      width: ghost?.offsetWidth ?? 0
    };
  };

  const cancelDrag = () => {
    if (dragged.value && pending?.element.isConnected) {
      const origin = getSpot(pending.element);
      fly(dragged.value.card, getDraggedSpot(), {
        ...origin,
        width:
          dragged.value.source === 'deck'
            ? pending.element.offsetHeight
            : origin.width
      });
    }
    dragged.value = null;
    pending = null;
  };

  useEventListener(window, 'pointermove', e => {
    if (!pending) return;
    if (!dragged.value) {
      const distance = Math.hypot(
        e.clientX - pending.startX,
        e.clientY - pending.startY
      );
      if (distance < DRAG_THRESHOLD_PX) return;
      if (!pending.canDrag) {
        pending = null;
        playCardAddDeniedSound();
        return;
      }
      dragged.value = { card: pending.card, source: pending.source };
      dragStartSound.value?.play();
    }
    updatePointer(e);
  });

  useEventListener(window, 'pointerup', e => {
    if (!dragged.value) {
      pending = null;
      return;
    }
    updatePointer(e);
    swallowNextClick();
    if (!willDrop.value) return cancelDrag();

    const { card, source } = dragged.value;
    const from = getDraggedSpot();
    dragged.value = null;
    pending = null;
    if (source === 'collection') {
      addAndFly(card, from);
    } else {
      removeCardFromDeck(card.cardId);
      fly(card, from, { ...from, width: from.width / 2 });
    }
  });

  // on touch devices, the browser cancels the pointer when the gesture turns out to be a scroll
  useEventListener(window, ['pointercancel', 'blur'], cancelDrag);
  useEventListener(window, 'keydown', e => {
    if (e.key === 'Escape' && dragged.value) {
      swallowClickAfterRelease();
      cancelDrag();
    }
  });

  const api: DeckCardDragContext = {
    deckZone,
    dragged,
    pointer,
    willDrop,
    flights,
    onPointerdown(event, { card, source, element, canDrag }) {
      if (!isEditingDeck.value || !element) return;
      if (event.button !== 0 || !event.isPrimary) return;
      pending = {
        card,
        source,
        element,
        canDrag,
        startX: event.clientX,
        startY: event.clientY
      };
    },
    addFromElement(card, element) {
      addAndFly(card, element ? getSpot(element) : getDraggedSpot());
    },
    endFlight(id) {
      flights.value = flights.value.filter(flight => flight.id !== id);
    }
  };

  provide(DeckCardDragInjectionKey, api);
  return api;
};

export const useDeckCardDrag = () => useSafeInject(DeckCardDragInjectionKey);
