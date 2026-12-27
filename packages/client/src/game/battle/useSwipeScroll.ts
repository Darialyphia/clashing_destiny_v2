import type { Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { TAP_SLOP, useSpentClick } from './useDrag';

/** How much of its speed it keeps after a millisecond, once it's released. */
const FRICTION = 0.995;
/** in pixels per millisecond: slower than that, it stops */
const SLOWEST = 0.03;
/** in milliseconds: held still for that long, it's put down and not thrown */
const STILL = 80;

/**
 * A row that scrolls sideways with a mouse too: by dragging it, like a finger does by itself, or with the wheel.
 */
export const useSwipeScroll = (row: Readonly<Ref<HTMLElement | null>>) => {
  const spendClick = useSpentClick();
  let press: { pointerId: number; x: number; from: number } | null = null;
  let isDragging = false;
  let last = { x: 0, time: 0 };
  /** in pixels per millisecond */
  let speed = 0;
  let frame = 0;

  const glide = (before: number) => {
    frame = requestAnimationFrame(now => {
      const elapsed = now - before;
      if (!row.value || Math.abs(speed) < SLOWEST) return;
      row.value.scrollLeft -= speed * elapsed;
      speed *= FRICTION ** elapsed;
      glide(now);
    });
  };
  const stop = () => cancelAnimationFrame(frame);
  onUnmounted(stop);

  useEventListener(row, 'pointerdown', event => {
    stop();
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    press = {
      pointerId: event.pointerId,
      x: event.clientX,
      from: row.value!.scrollLeft
    };
    isDragging = false;
    speed = 0;
    last = { x: event.clientX, time: event.timeStamp };
  });
  useEventListener(window, 'pointermove', event => {
    if (press?.pointerId !== event.pointerId || !row.value) return;
    const moved = event.clientX - press.x;
    if (!isDragging) {
      if (Math.abs(moved) < TAP_SLOP) return;
      isDragging = true;
      // the cards under it aren't clicked, nor what is around them
      spendClick();
    }
    row.value.scrollLeft = press.from - moved;
    const elapsed = event.timeStamp - last.time;
    if (elapsed <= 0) return;
    speed = (event.clientX - last.x) / elapsed;
    last = { x: event.clientX, time: event.timeStamp };
  });
  useEventListener(window, ['pointerup', 'pointercancel'], event => {
    if (press?.pointerId !== (event as PointerEvent).pointerId) return;
    press = null;
    if (isDragging && event.timeStamp - last.time < STILL) {
      glide(performance.now());
    }
  });
  // the picture of a card would be dragged instead
  useEventListener(row, 'dragstart', event => event.preventDefault());
  useEventListener(
    row,
    'wheel',
    event => {
      const { scrollWidth, clientWidth } = row.value!;
      if (scrollWidth <= clientWidth || event.deltaX) return;
      event.preventDefault();
      stop();
      row.value!.scrollLeft += event.deltaY;
    },
    { passive: false }
  );
};
