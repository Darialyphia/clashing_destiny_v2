import type { ComputedRef, InjectionKey } from 'vue';
import { useEventListener } from '@vueuse/core';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import type { CardFace, CardModifier } from './battle';
import { useBattleStage } from './useBattleStage';
import { TAP_SLOP, useSpentClick, useStageBoxes, type Box } from './useDrag';

/** In milliseconds. */
const HOVER_DELAY = 300;
/** while something else is going on with the mouse */
const BUSY_DELAY = 800;
/** from one card to the next, once one is open */
const NEXT_DELAY = 60;
const NEXT_WINDOW = 250;
const LONG_PRESS = 350;

/** A card of the board to show at a size it can be read at. */
export type CardDetails = {
  face: CardFace;
  /** where it is, on the board */
  spaceId?: string;
  /** it has abilities, that are used from its details: a tap opens them, and they stay */
  isUsable?: boolean;
  /** what affects it now */
  modifiers?: CardModifier[];
};
type Source = () => CardDetails | null;
/** How long it's shown: while the mouse is over it, while a finger is on it, or until the next press. */
type Mode = 'hovered' | 'held' | 'kept';

/**
 * Reads the small cards of the board: with a mouse, by staying over one for a moment.
 * With a finger, by holding one: it goes away with the finger.
 */
const makeCardDetails = () => {
  const { isTouchLike } = useBattleStage();
  const { boxOf } = useStageBoxes();
  const spendClick = useSpentClick();

  const open = shallowRef<{ source: Source; near: Box; mode: Mode } | null>(
    null
  );
  /** as it is now, even if it changes while it's read */
  const shown = computed(() => open.value?.source() ?? null);

  const isBusy = ref(false);
  let timer = 0;
  let closedAt = 0;
  let pressAt = { x: 0, y: 0 };
  let releasedAt = { x: -1, y: -1 };
  /** this press has shown a card: it isn't meant to do anything else */
  let wasHeld = false;
  /** the last press was: a click can't tell on every browser */
  let wasTouchLike = false;
  /** the card that this press has closed: the tap that follows doesn't open it again */
  let justClosed: Source | null = null;

  const close = () => {
    window.clearTimeout(timer);
    if (!open.value) return;
    open.value = null;
    closedAt = performance.now();
  };
  const show = (source: Source, element: Element, mode: Mode) => {
    window.clearTimeout(timer);
    if (!source()) return;
    open.value = { source, near: boxOf(element), mode };
    if (mode !== 'held') return;
    wasHeld = true;
    spendClick();
  };
  const showAfter = (
    delay: number,
    source: Source,
    element: Element,
    mode: Mode
  ) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => show(source, element, mode), delay);
  };

  useEventListener(
    window,
    'pointerdown',
    event => {
      justClosed = null;
      wasHeld = false;
      wasTouchLike = isTouchLike(event);
      if (open.value?.mode !== 'kept') return;
      if ((event.target as Element).closest('[data-details]')) return;
      justClosed = open.value.source;
      close();
    },
    { capture: true }
  );
  useEventListener(window, 'pointermove', event => {
    const { clientX, clientY } = event;
    if (!isTouchLike(event)) return;
    if (Math.hypot(clientX - pressAt.x, clientY - pressAt.y) < TAP_SLOP) return;
    window.clearTimeout(timer);
  });
  useEventListener(
    window,
    ['pointerup', 'pointercancel'],
    event => {
      const { clientX, clientY } = event as PointerEvent;
      releasedAt = { x: clientX, y: clientY };
      if (isTouchLike(event as PointerEvent)) window.clearTimeout(timer);
      if (open.value?.mode === 'held') close();
    },
    { capture: true }
  );
  useEventListener(window, 'keydown', event => {
    if (event.key === 'Escape') close();
  });
  // the card has left the board
  watch(shown, card => {
    if (!card) close();
  });
  onUnmounted(close);

  return {
    shown,
    near: computed(() => open.value?.near ?? null),
    isKept: computed(() => open.value?.mode === 'kept'),
    /** the press that is going on, or that just ended, was only for reading */
    wasHeld: () => wasHeld,
    close,
    /** targets are being picked: the details, that would cover some of them, take longer to come */
    isBusy,
    /** what makes the element of a card show its details */
    listenersOf: (source: Source) => {
      const elementOf = (event: Event) => event.currentTarget as Element;
      return {
        pointerenter: (event: PointerEvent) => {
          if (isTouchLike(event) || event.buttons) return;
          // something was dropped there: the mouse didn't go over it to read it
          const { clientX, clientY } = event;
          if (clientX === releasedAt.x && clientY === releasedAt.y) return;
          const isNext = performance.now() - closedAt < NEXT_WINDOW;
          const delay = isNext ? NEXT_DELAY : HOVER_DELAY;
          showAfter(
            isBusy.value ? BUSY_DELAY : delay,
            source,
            elementOf(event),
            'hovered'
          );
        },
        pointerleave: (event: PointerEvent) => {
          if (!isTouchLike(event) && open.value?.mode === 'hovered') close();
        },
        pointerdown: (event: PointerEvent) => {
          if (!isTouchLike(event)) return window.clearTimeout(timer);
          pressAt = { x: event.clientX, y: event.clientY };
          showAfter(LONG_PRESS, source, elementOf(event), 'held');
        },
        click: (event: MouseEvent) => {
          if (justClosed === source) return;
          // the keyboard has no pointer to leave the card with
          const isKept = !event.detail || wasTouchLike;
          if (event.detail && wasTouchLike && !source()?.isUsable) return;
          show(source, elementOf(event), isKept ? 'kept' : 'hovered');
        }
      };
    }
  };
};

export type CardDetailsState = ReturnType<typeof makeCardDetails>;
const DETAILS_KEY = Symbol('card_details') as InjectionKey<CardDetailsState>;

export const provideCardDetails = () => {
  const details = makeCardDetails();
  provide(DETAILS_KEY, details);
  return details;
};
export const useCardDetails = () => useSafeInject(DETAILS_KEY);

/** For the element of a card, with `v-on`. */
export const useDetailsOf = (card: ComputedRef<CardDetails | null>) =>
  useCardDetails().listenersOf(() => card.value);
