import type { Ref } from 'vue';
import { useEventListener } from '@vueuse/core';

/** In milliseconds: before the browser's own long press, that selects text. */
const LONG_PRESS = 350;
/** In pixels: past this, the finger is scrolling or dragging. */
const SLOP = 10;

/**
 * Hover cards ignore touch: this opens one while a finger holds its trigger.
 * Bind the result to the `open` model of the HoverCardRoot.
 */
export const useLongPressHoverCard = (
  trigger: Readonly<Ref<HTMLElement | null>>
) => {
  const isOpen = ref(false);
  let timer = 0;
  let press: { id: number; x: number; y: number } | null = null;
  /** this press has opened the hover card: it isn't meant to do anything else */
  let wasHeld = false;

  useEventListener(trigger, 'pointerdown', event => {
    window.clearTimeout(timer);
    wasHeld = false;
    if (event.pointerType !== 'touch') return;

    const { pointerId: id, clientX: x, clientY: y } = event;
    press = { id, x, y };
    timer = window.setTimeout(() => {
      // what was pressed may have moved away, like a card of the hand that grows
      const pressed = document.elementFromPoint(x, y);
      if (!trigger.value?.contains(pressed)) return;
      wasHeld = true;
      isOpen.value = true;
    }, LONG_PRESS);
  });

  useEventListener(window, 'pointermove', event => {
    if (event.pointerId !== press?.id) return;
    const distance = Math.hypot(
      event.clientX - press.x,
      event.clientY - press.y
    );
    if (distance > SLOP) window.clearTimeout(timer);
  });

  useEventListener(
    window,
    ['pointerup', 'pointercancel'],
    event => {
      if ((event as PointerEvent).pointerId !== press?.id) return;
      window.clearTimeout(timer);
      press = null;
      if (wasHeld) isOpen.value = false;
    },
    { capture: true }
  );

  // no click on what is under the text, and no focus, that would open it again
  useEventListener(
    trigger,
    'touchend',
    event => {
      if (wasHeld && event.cancelable) event.preventDefault();
    },
    { passive: false }
  );
  useEventListener(trigger, 'contextmenu', event => {
    if (!wasHeld) return;
    event.preventDefault();
    event.stopPropagation();
  });

  onUnmounted(() => window.clearTimeout(timer));

  return isOpen;
};
