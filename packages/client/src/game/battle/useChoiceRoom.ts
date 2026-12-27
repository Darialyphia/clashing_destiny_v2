import type { Ref } from 'vue';
import { useElementSize } from '@vueuse/core';
import { useBattleStage } from './useBattleStage';

export const CARD = { width: 127, height: 184 };

/** The part of the window that is for cards, in units, and how large they are allowed to be there. */
export const useChoiceRoom = (
  element: Readonly<Ref<HTMLElement | null>>,
  /** a card can't be read under this scale: it has to be shown larger */
  readable = { phone: 1.35, desktop: 1.55 }
) => {
  const { unit, isPhone, width: stageWidth } = useBattleStage();
  const { width, height } = useElementSize(element);
  return computed(() => {
    const room = {
      width: width.value / unit.value,
      height: height.value / unit.value
    };
    return {
      ...room,
      isReady: width.value > 0,
      ...(isPhone.value
        ? { gap: 10, maxScale: 1.7, readable: readable.phone }
        : { gap: 28, maxScale: 2.3, readable: readable.desktop }),
      /** The buttons are on one side of it, on a phone: how far to go to be in the middle of the stage, if it's possible. */
      toMiddle: (contentWidth: number) => {
        if (!isPhone.value) return 0;
        const left =
          (element.value?.offsetLeft ?? 0) / unit.value + room.width / 2;
        const off = stageWidth.value / unit.value / 2 - left;
        return Math.max(0, Math.min(off, (room.width - contentWidth) / 2));
      }
    };
  });
};

/** The largest cards that fit, in one row or two. */
export const fitCards = (
  count: number,
  room: { width: number; height: number; gap: number; maxScale: number }
) =>
  [1, 2]
    .map(rows => {
      const perRow = Math.ceil(count / rows);
      const scale = Math.min(
        (room.width - room.gap * (perRow - 1)) / (perRow * CARD.width),
        (room.height - room.gap * (rows - 1)) / (rows * CARD.height),
        room.maxScale
      );
      return {
        scale,
        width: perRow * CARD.width * scale + room.gap * (perRow - 1)
      };
    })
    .reduce((best, layout) => (layout.scale > best.scale ? layout : best));
