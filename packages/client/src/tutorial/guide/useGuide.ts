import type { InjectionKey } from 'vue';
import { useRafFn } from '@vueuse/core';
import type { Nullable } from '@game/shared';
import { useStageBoxes, type Box } from '@/game/battle/useDrag';
import { useCardPlay } from '@/game/battle/useCardPlay';
import { useSpotlight } from '@/game/battle/useSpotlight';
import { useUnitOrders } from '@/game/battle/useUnitOrders';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  useIsCurrentTextBoxHidden,
  useTutorial
} from '@/pages/client/tutorial/useTutorial';

/** What is shown of an element: the hand has no size of its own, and a card of the hand is larger while it's read. */
const elementsOf = (element: Element) => {
  // the whole hand is where its cards are held: it doesn't grow with the one that is read
  const cards = [...element.querySelectorAll('[data-card]')];
  if (element.matches('.hand') && cards.length) return cards;
  const faces = [...element.querySelectorAll('.face')];
  return element.closest('.hand') && faces.length ? faces : [element];
};

/** Where something is on the stage, followed on every frame: it can move, or be drawn again somewhere else. */
export const useTrackedBox = (find: () => Nullable<Element>) => {
  const { boxOf } = useStageBoxes();
  const box = shallowRef<Box | null>(null);
  const measure = () => {
    const element = find();
    if (!element?.isConnected) return null;
    const boxes = elementsOf(element).map(boxOf);
    const left = Math.min(...boxes.map(({ left }) => left));
    const right = Math.max(...boxes.map(({ right }) => right));
    const top = Math.min(...boxes.map(({ top }) => top));
    const bottom = Math.max(...boxes.map(({ bottom }) => bottom));
    const center = { x: (left + right) / 2, y: (top + bottom) / 2 };
    return { left, right, top, bottom, center };
  };
  useRafFn(() => {
    const now = measure();
    const before = box.value;
    const isSame =
      now && before
        ? now.left === before.left &&
          now.right === before.right &&
          now.top === before.top &&
          now.bottom === before.bottom
        : now === before;
    if (!isSame) box.value = now;
  });
  return box;
};

/** Leaves the board to what happens on it: what the player drags, or the card that the opponent shows. */
const makeGuide = () => {
  const { dragged } = useCardPlay();
  const { held } = useUnitOrders();
  const { card } = useSpotlight();
  const { currentStepTextBox, isCurrentStepFailed, isGameOver, tutorial } =
    useTutorial();
  const isTextHidden = useIsCurrentTextBoxHidden();
  const isAside = computed(
    () =>
      isTextHidden.value ||
      isCurrentStepFailed.value ||
      isGameOver.value ||
      !!dragged.value ||
      !!held.value ||
      !!card.value
  );
  /** Where the step asks to drag something from, and to. */
  const findGestureEnd = (end: 'from' | 'to'): Nullable<HTMLElement> => {
    try {
      return currentStepTextBox.value?.gesture?.[end](tutorial.value.ctx);
    } catch {
      // a mission looks for its cards wherever they should be: one of them can be on its way there
      return null;
    }
  };
  return { isAside, findGestureEnd };
};
const GUIDE_KEY = Symbol('tutorial_guide') as InjectionKey<
  ReturnType<typeof makeGuide>
>;
export const provideGuide = () => {
  const guide = makeGuide();
  provide(GUIDE_KEY, guide);
  return guide;
};
export const useGuide = () => useSafeInject(GUIDE_KEY);
