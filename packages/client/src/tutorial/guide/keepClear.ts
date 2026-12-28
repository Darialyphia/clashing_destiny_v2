import {
  detectOverflow,
  type Middleware,
  type Placement,
  type Side
} from '@floating-ui/vue';
import type { Box } from '@/game/battle/useDrag';

const OPPOSITES: Record<Side, Side> = {
  top: 'bottom',
  right: 'left',
  bottom: 'top',
  left: 'right'
};
/** The side it was made for, the one across, then the two others; then again, along an edge instead of centered. */
const placementsFrom = (initial: Placement): Placement[] => {
  const side = initial.split('-')[0] as Side;
  const others: Side[] =
    side === 'top' || side === 'bottom' ? ['left', 'right'] : ['top', 'bottom'];
  const sides = [side, OPPOSITES[side], ...others];
  return [
    ...sides,
    ...sides.flatMap(side => [`${side}-start`, `${side}-end`] as Placement[])
  ];
};

type Attempt = { placement: Placement; cut: number; hidden: number };

/**
 * Takes the first placement that is all on the screen, and hides none of these boxes of the stage.
 * When there is none, a text that can be read comes first, then the one that hides the least.
 * It replaces `flip`, that only knows about the screen. Goes after `shift`.
 */
export const keepClear = (boxes: Box[], padding: number): Middleware => ({
  name: 'keepClear',
  async fn(state) {
    const { x, y, rects, placement, initialPlacement, middlewareData } = state;
    const { attempts = [], isSettled } = (middlewareData.keepClear ?? {}) as {
      attempts?: Attempt[];
      isSettled?: boolean;
    };
    if (isSettled) return {};

    const { width, height } = rects.floating;
    const overflow = await detectOverflow(state, { padding });
    const cut = Object.values(overflow).reduce(
      // under a pixel, it's only a matter of rounding
      (total, side) => total + (side > 1 ? side : 0),
      0
    );
    const hidden = boxes.reduce((total, box) => {
      const across = Math.min(x + width, box.right) - Math.max(x, box.left);
      const down = Math.min(y + height, box.bottom) - Math.max(y, box.top);
      return total + Math.max(0, across) * Math.max(0, down);
    }, 0);
    if (!cut && !hidden) return {};

    const tried = [...attempts, { placement, cut, hidden }];
    const next = placementsFrom(initialPlacement)[tried.length];
    if (next) return { data: { attempts: tried }, reset: { placement: next } };

    const [best] = tried.toSorted(
      (a, b) => a.cut - b.cut || a.hidden - b.hidden
    );
    return {
      data: { isSettled: true },
      reset: { placement: best.placement }
    };
  }
});
