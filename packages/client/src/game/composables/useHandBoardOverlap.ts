import { unrefElement, useWindowSize, type MaybeElementRef } from '@vueuse/core';
import { useGameUi } from './useGameClient';

/**
 * How many pixels a hand has to slide by, away from the board, to stop covering the base next to it.
 * `wrapper` must not be moved by the result: it tells where the hand is before sliding.
 */
export const useHandBoardOverlap = (
  wrapper: MaybeElementRef,
  getOverlap: (rects: { wrapper: DOMRect; board: DOMRect }) => number
) => {
  const ui = useGameUi();
  const { width, height } = useWindowSize();
  const overlap = ref(0);

  watch(
    [() => unrefElement(wrapper), width, height],
    ([wrapperEl]) => {
      const boardEl = ui.value.DOMSelectors.boardInner.element;
      if (!wrapperEl || !boardEl) return;

      overlap.value = Math.max(
        0,
        getOverlap({
          wrapper: wrapperEl.getBoundingClientRect(),
          board: boardEl.getBoundingClientRect()
        })
      );
    },
    { immediate: true, flush: 'post' }
  );

  return overlap;
};
