import { usePlaySound } from '@/shared/composables/useSoundEffect';
import { scoreId, type BattleField } from './battle';
import { spot, type BattleFx } from './useBattleFx';
import { useStageBoxes } from './useDrag';

/** In milliseconds. */
const LEAVE = 420;
const MOVE = 620;
const ENTER = 480;
/** how far they slide when they come and go, in parts of their width */
const SLIDE = '150%';

const wait = (duration: number) =>
  new Promise(resolve => window.setTimeout(resolve, duration));

/**
 * How the Locations go over the battlefields, from left to right.
 * `apply` puts the card in its new place, where its element is a new one: nothing is left of the last animation.
 */
export const makeLocationMotion = (fx: BattleFx) => {
  const { boxOf } = useStageBoxes();
  const playSound = usePlaySound();
  const cardOf = (id: BattleField['id']) =>
    fx.find(`${spot(scoreId({ id }))} .medallion`);

  return {
    /** it fades away toward the right */
    leave: async (id: BattleField['id'], apply: () => void) => {
      const card = cardOf(id);
      if (card) {
        playSound('whoosh');
        fx.animate(
          card,
          [
            { transform: 'none', opacity: 1 },
            { transform: `translateX(${SLIDE}) scale(0.9)`, opacity: 0 }
          ],
          // it stays away until its element is gone
          { duration: LEAVE, easing: 'ease-in', fill: 'forwards' }
        );
        await wait(LEAVE);
      }
      apply();
    },
    move: async (
      fromId: BattleField['id'],
      toId: BattleField['id'],
      apply: () => void
    ) => {
      const from = cardOf(fromId);
      const start = from && boxOf(from).center;
      apply();
      await nextTick();
      const card = cardOf(toId);
      if (!start || !card) return;
      const end = boxOf(card).center;
      const at = (part: number) =>
        `translate(${(start.x - end.x) * part}px, ${(start.y - end.y) * part}px)`;
      playSound('move-card');
      fx.animate(
        card,
        [
          { transform: at(1) },
          { transform: `${at(0.5)} scale(1.3)`, offset: 0.5 },
          { transform: 'none' }
        ],
        { duration: MOVE, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }
      );
      await wait(MOVE);
    },
    /** it fades in from the left */
    enter: async (id: BattleField['id'], apply: () => void) => {
      apply();
      await nextTick();
      const card = cardOf(id);
      if (!card) return;
      playSound('play-card');
      fx.animate(
        card,
        [
          { transform: `translateX(-${SLIDE}) scale(0.9)`, opacity: 0 },
          { transform: 'none', opacity: 1 }
        ],
        { duration: ENTER, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }
      );
      await wait(ENTER);
    }
  };
};
