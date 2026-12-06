import gsap from 'gsap';
import type { MaybeRefOrGetter } from 'vue';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import {
  useFxEvent,
  useGameClient,
  useGameUi
} from './useGameClient';

const DURATION = 0.45;
const STAGGER = 0.08;

export type CardToHandSource = 'deck' | 'reserve';

export type IncomingCard = {
  cardId: string;
  source: CardToHandSource;
  // the opponent's drawn cards are not sent to the client, so their ghost only has a back
  hasFront: boolean;
};

export const cardToHandGhostSelector = (cardId: string) =>
  `[data-card-to-hand-ghost="${cardId}"]`;

const handCardSelector = (playerId: string, cardId: string) =>
  `#hand-${playerId} [data-hand-card="${cardId}"]`;

// x / y / scale that center a fixed element positioned at 0,0 on a rect and match its width
const fitOnRect = (el: HTMLElement, rect: DOMRect) => ({
  x: rect.left + rect.width / 2 - el.offsetWidth / 2,
  y: rect.top + rect.height / 2 - el.offsetHeight / 2,
  scale: rect.width / el.offsetWidth
});

/**
 * Slides cards from the main deck or the reserve to the hand of `playerId`.
 * A ghost of the card is created on top of its source before it leaves it,
 * then flies to the card's slot in the hand, which stays hidden until the ghost lands on it.
 */
export const useCardToHandFx = (
  playerId: MaybeRefOrGetter<string>,
  options: { isFaceDownInHand: (card: CardViewModel) => boolean }
) => {
  const { client } = useGameClient();
  const ui = useGameUi();

  // each of these cards has a ghost flying to its slot in the hand
  const incomingCards = ref<IncomingCard[]>([]);
  const incomingCardIds = computed(() =>
    incomingCards.value.map(card => card.cardId)
  );

  // cards moved during a batch (drawing for the turn, drawing several cards...)
  // fly together once the outermost batch ends instead of one after the other
  let batchDepth = 0;

  const sound = useSoundEffect('whoosh3', {
    rateVariance: 0.05,
    throttle: 100
  });

  const getSource = (event: {
    from: string | null;
    to: string;
  }): CardToHandSource | null => {
    if (event.to !== CARD_LOCATIONS.HAND) return null;
    if (event.from === CARD_LOCATIONS.MAIN_DECK) return 'deck';
    if (event.from === CARD_LOCATIONS.RESERVE) return 'reserve';
    return null;
  };

  // reserved cards are face down, the last one is on top of the stack
  const findReserveCard = () => {
    const zone = ui.value.DOMSelectors.reserveZone(toValue(playerId)).element;
    return zone?.querySelector<HTMLElement>('.reserve-card:last-of-type') ?? null;
  };

  const findDeck = () => {
    const deck = ui.value.DOMSelectors.mainDeck(toValue(playerId)).element;
    const topCard = deck?.querySelector<HTMLElement>('.pile-item:last-child');
    if (!deck || !topCard) return null;
    return {
      topCard,
      rotation: parseFloat(getComputedStyle(deck).rotate) || 0
    };
  };

  const getGhostElements = (cardId: string) => {
    const root = document.querySelector<HTMLElement>(
      cardToHandGhostSelector(cardId)
    );
    if (!root) return null;
    return {
      big: root.querySelector<HTMLElement>('.ghost-big')!,
      faces: root.querySelector<HTMLElement>('.ghost-faces')!
    };
  };

  const isFaceDownInHand = (cardId: string) => {
    const card = client.value.stateManager.getCard(cardId);
    return !card || options.isFaceDownInHand(card);
  };

  const flush = async () => {
    if (!incomingCards.value.length) return;

    // the hand needs to render the incoming cards to know where they land
    client.value.triggerStateUpdate();
    await nextTick();
    // processing the snapshot can keep the main thread busy for a while, starting the flight
    // on the next frame avoids skipping its beginning
    await new Promise(resolve => requestAnimationFrame(resolve));

    sound.value?.play();
    const tl = gsap.timeline();
    const ease = 'power2.inOut';
    incomingCards.value.forEach(({ cardId }, index) => {
      const els = getGhostElements(cardId);
      const target = document.querySelector<HTMLElement>(
        handCardSelector(toValue(playerId), cardId)
      );
      if (!els || !target) return;

      const to = target.getBoundingClientRect();
      const at = index * STAGGER;

      tl.to(
        els.big,
        { ...fitOnRect(els.big, to), rotation: 0, duration: DURATION, ease },
        at
      );
      tl.to(
        els.faces,
        {
          rotationY: isFaceDownInHand(cardId) ? 180 : 0,
          duration: DURATION,
          ease
        },
        at
      );

    });

    await tl;
    incomingCards.value = [];
  };

  // the ghosts must cover their source before the cards leave it
  const createGhosts = async (
    cards: Array<{ cardId: string; playerId: string; source: CardToHandSource }>
  ) => {
    const placements: Array<() => void> = [];
    for (const { cardId, source, ...card } of cards) {
      if (card.playerId !== toValue(playerId)) continue;
      if (incomingCardIds.value.includes(cardId)) continue;

      const deck = source === 'reserve' ? null : findDeck();
      const startEl = source === 'reserve' ? findReserveCard() : deck?.topCard;
      if (!startEl) continue;
      const from = startEl.getBoundingClientRect();
      const width = startEl.offsetWidth;
      const rotation = deck?.rotation ?? 0;
      placements.push(() => {
        const els = getGhostElements(cardId);
        if (!els) return;
        // the deck card is rotated, so its bounding rect can't give its size
        gsap.set(els.big, {
          ...fitOnRect(els.big, from),
          scale: width / els.big.offsetWidth,
          rotation,
          autoAlpha: 1
        });
        gsap.set(els.faces, { rotationY: 180, transformPerspective: 800 });
      });

      incomingCards.value.push({
        cardId,
        source,
        hasFront: !!client.value.stateManager.getCard(cardId)
      });
    }
    if (!placements.length) return;

    await nextTick();
    placements.forEach(place => place());
  };

  const startBatch = () => {
    batchDepth++;
  };
  const endBatch = async () => {
    batchDepth = Math.max(0, batchDepth - 1);
    if (batchDepth === 0) await flush();
  };

  useFxEvent(FX_EVENTS.BEFORE_DRAW_FOR_TURN, startBatch);
  useFxEvent(FX_EVENTS.AFTER_DRAW_FOR_TURN, endBatch);

  useFxEvent(FX_EVENTS.PLAYER_BEFORE_DRAW, startBatch);
  useFxEvent(FX_EVENTS.PLAYER_AFTER_DRAW, endBatch);

  useFxEvent(FX_EVENTS.CARD_BEFORE_CHANGE_LOCATION, async event => {
    const source = getSource(event);
    if (!source) return;
    await createGhosts([
      { cardId: event.card, playerId: event.player, source }
    ]);
  });

  useFxEvent(FX_EVENTS.CARD_AFTER_CHANGE_LOCATION, async event => {
    if (!getSource(event) || batchDepth > 0) return;
    await flush();
  });

  return { incomingCards, incomingCardIds };
};
