import { useEventListener } from '@vueuse/core';
import { useBattleStage, type StagePoint } from './useBattleStage';

/** In screen pixels: less than that is a tap. */
export const TAP_SLOP = 8;
/** In milliseconds: long enough to be read. */
const REFUSAL_DURATION = 1800;
/** In milliseconds: past this, where it can go isn't going to be known. */
const LONGEST_ANSWER = 3000;

export type Box = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  center: StagePoint;
};
/** Its center is where what is dropped goes. */
export type DropZone = Box & { id: string };
export type Press<T> = {
  item: T;
  element: HTMLElement;
  pointerId: number;
  isTouch: boolean;
  x: number;
  y: number;
};
/** Why something can't be dragged, to tell it there. */
export type Refusal = { key: number; id: string; reason: string };

/** The place of an element on the stage, in pixels. */
export const useStageBoxes = () => {
  const { element: stage, unit, toStage } = useBattleStage();
  const boxOf = (element: Element): Box => {
    const box = element.getBoundingClientRect();
    const from = toStage({ x: box.left, y: box.top });
    const to = toStage({ x: box.right, y: box.bottom });
    return {
      left: from.x,
      top: from.y,
      right: to.x,
      bottom: to.y,
      center: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
    };
  };
  /** the elements marked with `data-drop`, among the ones with these ids */
  const zonesOf = (ids: { has: (id: string) => boolean }): DropZone[] =>
    [...(stage.value?.querySelectorAll<HTMLElement>('[data-drop]') ?? [])]
      .filter(element => ids.has(element.dataset.drop!))
      .map(element => ({
        ...boxOf(element),
        id: element.dataset.drop!,
        center: boxOf(element.querySelector('[data-land]') ?? element).center
      }));
  /** The one under the pointer, or right next to it: a finger can be a bit off. */
  const zoneAt = (
    zones: DropZone[],
    { x, y }: StagePoint,
    isTouch: boolean
  ) => {
    const slack = (isTouch ? 14 : 6) * unit.value;
    return (
      zones
        .map(zone => ({
          zone,
          gap: Math.hypot(
            Math.max(zone.left - x, 0, x - zone.right),
            Math.max(zone.top - y, 0, y - zone.bottom)
          ),
          toMiddle: Math.hypot(
            x - (zone.left + zone.right) / 2,
            y - (zone.top + zone.bottom) / 2
          )
        }))
        .filter(({ gap }) => gap < slack)
        .sort((a, b) => a.gap - b.gap || a.toMiddle - b.toMiddle)[0]?.zone ??
      null
    );
  };
  return { boxOf, zonesOf, zoneAt };
};

/** Drops the click that comes at the end of a press that was more than a tap: it isn't meant for what is under it. */
export const useSpentClick = () => {
  let isSpent = false;
  useEventListener(
    window,
    'click',
    event => {
      if (!isSpent || !event.detail) return;
      isSpent = false;
      event.stopPropagation();
      event.preventDefault();
    },
    { capture: true }
  );
  useEventListener(window, 'pointerdown', () => (isSpent = false), {
    capture: true
  });
  return () => {
    isSpent = true;
  };
};

/** It goes away by itself. */
export const useRefusal = () => {
  const refusal = shallowRef<Refusal | null>(null);
  watch(refusal, (_, __, onCleanup) => {
    const timer = window.setTimeout(
      () => (refusal.value = null),
      REFUSAL_DURATION
    );
    onCleanup(() => window.clearTimeout(timer));
  });
  return {
    refusal,
    refuse: (id: string, reason: string) => {
      refusal.value = { key: (refusal.value?.key ?? 0) + 1, id, reason };
    }
  };
};

export type DragOptions<T> = {
  whyNot: (item: T) => string | null;
  /** when it takes more than moving to start a drag, from how far the pointer is, in screen pixels */
  isPull?: (press: Press<T>, moved: StagePoint) => boolean;
  /** it moves, but doesn't pull. It can hand over the press to something else, that is measured from there */
  onSlide?: (
    pointer: StagePoint,
    moved: StagePoint
  ) => Pick<Press<T>, 'item' | 'element'> | null;
  onStart: (press: Press<T>) => void;
  /** the ids of the places it can go to, once it has started */
  targets: () => { has: (id: string) => boolean };
  /** they aren't known yet: what is released before stays there until they are, and is then dropped or taken back */
  isAsking?: () => boolean;
  onAim: (id: string | null) => void;
  onDrop: (zone: DropZone) => void;
  onCancel: () => void;
  /** places that look like it could go there, by id, with why it can't */
  notTargets?: (item: T) => Map<string, string>;
};

/**
 * Drags something of the battle to a place that is marked with `data-drop`, with a mouse or a finger.
 * A press that doesn't move stays a tap. What the drag looks like is up to the caller.
 */
export const useDrag = <T extends { id: string }>(options: DragOptions<T>) => {
  const { toStage } = useBattleStage();
  const { zonesOf, zoneAt } = useStageBoxes();
  const spendClick = useSpentClick();
  const { refusal, refuse } = useRefusal();

  let press: Press<T> | null = null;
  let isDragging = false;
  let pointer: StagePoint = { x: 0, y: 0 };
  let zones: DropZone[] = [];
  let aimed: DropZone | null = null;
  /** the pointer let go of it, and has nothing to do with it any more */
  let isReleased = false;
  let answerTimer = 0;

  const end = () => {
    window.clearTimeout(answerTimer);
    press = null;
    isDragging = false;
    isReleased = false;
    aimed = null;
  };
  const cancel = () => {
    const wasDragging = isDragging;
    end();
    if (wasDragging) options.onCancel();
  };

  const release = () => {
    if (!aimed) {
      if (!press || !isDragging) return cancel();
      const { item, isTouch } = press;
      const reasons = options.notTargets?.(item) ?? new Map<string, string>();
      const place = zoneAt(zonesOf(reasons), pointer, isTouch);
      cancel();
      if (place) refuse(item.id, reasons.get(place.id)!);
      return;
    }
    const zone = aimed;
    end();
    options.onDrop(zone);
  };

  // where it can go is sometimes only known once it has started
  watch(
    options.targets,
    ids => {
      if (!isDragging || !press) return;
      zones = zonesOf(ids);
      aimed = zoneAt(zones, pointer, press.isTouch);
      options.onAim(aimed?.id ?? null);
      if (isReleased && !options.isAsking?.()) release();
    },
    { flush: 'post' }
  );
  useEventListener(window, 'pointermove', event => {
    if (press?.pointerId !== event.pointerId || isReleased) return;
    pointer = toStage({ x: event.clientX, y: event.clientY });
    if (!isDragging) {
      const moved = { x: event.clientX - press.x, y: event.clientY - press.y };
      if (Math.hypot(moved.x, moved.y) < TAP_SLOP) return;
      spendClick();
      if (options.isPull && !options.isPull(press, moved)) {
        const next = options.onSlide?.(pointer, moved);
        if (next && next.item.id !== press.item.id) {
          press = { ...press, ...next, x: event.clientX, y: event.clientY };
        }
        return;
      }
      const { item, element } = press;
      // it left the board since it was pressed
      if (!element.isConnected) {
        end();
        return;
      }
      const reason = options.whyNot(item);
      if (reason) {
        refuse(item.id, reason);
        end();
        return;
      }
      isDragging = true;
      refusal.value = null;
      // it keeps the pointer, even out of the window
      element.setPointerCapture(event.pointerId);
      options.onStart(press);
      zones = zonesOf(options.targets());
    }
    aimed = zoneAt(zones, pointer, press.isTouch);
    options.onAim(aimed?.id ?? null);
  });
  useEventListener(window, 'pointerup', event => {
    if (press?.pointerId !== event.pointerId || isReleased) return;
    if (isDragging && options.isAsking?.()) {
      isReleased = true;
      answerTimer = window.setTimeout(cancel, LONGEST_ANSWER);
      return;
    }
    release();
  });
  useEventListener(window, 'pointercancel', event => {
    if (press?.pointerId === event.pointerId && !isReleased) cancel();
  });
  useEventListener(
    window,
    'keydown',
    event => {
      if (event.key !== 'Escape' || !isDragging) return;
      // it isn't meant for the menu
      event.stopPropagation();
      cancel();
    },
    { capture: true }
  );
  onUnmounted(cancel);

  return {
    refusal,
    /** where the pointer is on the stage */
    pointerAt: () => pointer,
    onPointerDown: (
      event: PointerEvent,
      item: T,
      element = event.currentTarget as HTMLElement
    ) => {
      if (press || event.button !== 0) return;
      pointer = toStage({ x: event.clientX, y: event.clientY });
      press = {
        item,
        element,
        pointerId: event.pointerId,
        isTouch: event.pointerType === 'touch',
        x: event.clientX,
        y: event.clientY
      };
    }
  };
};
