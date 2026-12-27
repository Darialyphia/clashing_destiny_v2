import type { Ref } from 'vue';
import { usePreferredReducedMotion, useRafFn } from '@vueuse/core';
import type { HandCard } from './battle';
import { useBattleStage, type StagePoint } from './useBattleStage';
import { useCardPlay } from './useCardPlay';
import {
  useDrag,
  useStageBoxes,
  type DragOptions,
  type Press
} from './useDrag';

/** In milliseconds, from the release to the moment the card is on the board. */
const LANDING = 130;
const MAX_LEAN = 26;

/**
 * Takes a card out of the hand and lets go of it over the board.
 * The card is moved outside of Vue, through CSS variables: nothing is rendered again while it follows the pointer.
 */
export const useCardDrag = (
  hand: Readonly<Ref<HTMLElement | null>>,
  /** in pixels, and the scale of the card once it's out of the hand */
  size: () => { width: number; height: number; dragScale: number },
  gesture: Pick<DragOptions<HandCard>, 'isPull' | 'onSlide'>
) => {
  const { unit, width } = useBattleStage();
  const { boxOf } = useStageBoxes();
  const play = useCardPlay();
  const { aimedAt } = play;
  const motion = usePreferredReducedMotion();
  const isLanding = ref(false);

  let held: Press<HandCard> | null = null;
  /** where the pointer was when the card was last drawn */
  let last: StagePoint = { x: 0, y: 0 };
  /** the top middle of the hand, that cards are placed from */
  let origin: StagePoint = { x: 0, y: 0 };
  let landAt: StagePoint | null = null;
  /** which side of the pointer the card goes to when there is no room above it */
  let side = 1;
  let pose = { x: 0, y: 0, scale: 1, leanX: 0, leanY: 0 };

  /**
   * Where the card wants to be: hanging from the cursor by its top left corner,
   * or above a finger, that would hide it.
   */
  const goal = () => {
    const { width: cardWidth, height: cardHeight, dragScale } = size();
    const pointer = drag.pointerAt();
    if (landAt) return { ...landAt, scale: dragScale * 0.55 };
    const scale = dragScale * (aimedAt.value ? 0.86 : 1);
    const halfWidth = (cardWidth * scale) / 2;
    const halfHeight = (cardHeight * scale) / 2;
    if (!held?.isTouch) {
      return { x: pointer.x + halfWidth, y: pointer.y + halfHeight, scale };
    }
    const y = pointer.y - halfHeight - 26 * unit.value;
    const highest = halfHeight + 6 * unit.value;
    const missing = Math.max(0, highest - y) / halfHeight;
    if (!missing) side = pointer.x > width.value / 2 ? -1 : 1;
    const aside = Math.min(1, missing) * (halfWidth + 34 * unit.value);
    return {
      x: pointer.x + side * aside,
      y: Math.max(y, highest),
      scale
    };
  };

  const draw = () => {
    if (!held) return;
    const { style } = held.element;
    const { height } = size();
    style.setProperty('--drag-x', `${pose.x - origin.x}px`);
    style.setProperty('--drag-y', `${pose.y - origin.y - height / 2}px`);
    style.setProperty('--drag-scale', `${pose.scale}`);
    style.setProperty('--lean-x', `${pose.leanX}deg`);
    style.setProperty('--lean-y', `${pose.leanY}deg`);
  };
  const follow = useRafFn(
    ({ delta }) => {
      const to = goal();
      const pointer = drag.pointerAt();
      const moved = { x: pointer.x - last.x, y: pointer.y - last.y };
      last = pointer;
      const isCalm = motion.value === 'reduce';
      const speed = isCalm ? 1 : 1 - Math.exp(-delta / 34);
      // the faster it goes, the more it leans
      const lean = (distance: number) => {
        if (isCalm || landAt || !delta) return 0;
        const pace = (distance / delta) * (68 / size().width);
        return Math.max(-1, Math.min(1, pace)) * MAX_LEAN;
      };
      // it moves with the pointer, and only what is left to get to its place takes time
      const from = landAt
        ? { x: pose.x, y: pose.y }
        : { x: pose.x + moved.x, y: pose.y + moved.y };
      pose = {
        x: from.x + (to.x - from.x) * speed,
        y: from.y + (to.y - from.y) * speed,
        scale: pose.scale + (to.scale - pose.scale) * speed,
        leanX: pose.leanX + (lean(-moved.y) - pose.leanX) * speed * 0.6,
        leanY: pose.leanY + (lean(moved.x) - pose.leanY) * speed * 0.6
      };
      draw();
    },
    { immediate: false }
  );
  const letGo = () => {
    follow.pause();
    held = null;
    landAt = null;
    isLanding.value = false;
  };

  const drag = useDrag<HandCard>({
    ...gesture,
    whyNot: play.whyNot,
    targets: () => play.targets.value,
    isAsking: play.isAsking,
    onStart: press => {
      held = press;
      const handBox = boxOf(hand.value!);
      origin = { x: handBox.left, y: handBox.top };
      // it's larger than its place in the hand while it's read
      const box = boxOf(press.element.querySelector('.face') ?? press.element);
      pose = {
        ...box.center,
        scale: (box.right - box.left) / size().width,
        leanX: 0,
        leanY: 0
      };
      last = drag.pointerAt();
      play.pickUp(press.item);
      draw();
      follow.resume();
    },
    onAim: play.aim,
    onDrop: zone => {
      landAt = zone.center;
      isLanding.value = true;
      window.setTimeout(() => {
        letGo();
        play.play();
      }, LANDING);
    },
    onCancel: () => {
      letGo();
      play.cancel();
    }
  });
  onUnmounted(() => {
    letGo();
    play.cancel();
  });

  return {
    isLanding,
    refusal: drag.refusal,
    onPointerDown: (
      event: PointerEvent,
      card: HandCard,
      element?: HTMLElement
    ) => {
      if (!isLanding.value) drag.onPointerDown(event, card, element);
    }
  };
};
