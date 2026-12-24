import { usePreferredReducedMotion, useScroll } from '@vueuse/core';
import { clamp } from 'lodash-es';

// a shorter move is a click
const DRAG_THRESHOLD = 5;
// a longer drag always leaves the current slide
const SWIPE_THRESHOLD = 40;
// how far a flick carries on, in ms at the speed it was released at
const FLICK_DURATION = 150;
// in px per ms
const MAX_FLICK_VELOCITY = 3;

/**
 * A row of slides that scrolls horizontally and snaps to the center of one of them. Touch screens and touchpads use the
 * native scroll, this adds dragging with a mouse and going to a given slide.
 *
 * The track must be positioned, and have the slides as its only children. Its scroll-snap-type must be `none` while
 * `isFree`.
 */
export const useSnapCarousel = (track: Ref<HTMLElement | null>) => {
  const reducedMotion = usePreferredReducedMotion();

  // the slide that is being scrolled to
  const targetIndex = ref<number | null>(null);
  const centeredIndex = ref(0);
  const activeIndex = computed(() => targetIndex.value ?? centeredIndex.value);

  const slides = () => Array.from(track.value?.children ?? []) as HTMLElement[];
  const scrollLeftOf = (slide: HTMLElement) => {
    const { clientWidth, scrollWidth } = track.value!;
    return clamp(
      slide.offsetLeft + slide.offsetWidth / 2 - clientWidth / 2,
      0,
      scrollWidth - clientWidth
    );
  };
  const closestIndex = (scrollLeft: number) => {
    const distances = slides().map(slide =>
      Math.abs(scrollLeftOf(slide) - scrollLeft)
    );
    return Math.max(0, distances.indexOf(Math.min(...distances)));
  };

  const updateCenteredIndex = () => {
    if (track.value) centeredIndex.value = closestIndex(track.value.scrollLeft);
  };

  useScroll(track, {
    onScroll: updateCenteredIndex,
    onStop: () => {
      updateCenteredIndex();
      targetIndex.value = null;
    }
  });

  const scrollToSlide = (index: number) => {
    const slide = slides()[index];
    if (!track.value || !slide) return;
    const left = scrollLeftOf(slide);
    // nothing would scroll, so nothing would tell that it stopped
    if (Math.abs(left - track.value.scrollLeft) < 1) return;
    targetIndex.value = index;
    track.value.scrollTo({
      left,
      behavior: reducedMotion.value === 'reduce' ? 'instant' : 'smooth'
    });
  };

  const drag = shallowRef<{
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    startIndex: number;
    lastX: number;
    lastTime: number;
    // in px per ms
    velocity: number;
    hasMoved: boolean;
  } | null>(null);
  const isDragging = ref(false);

  const onPointerdown = (event: PointerEvent) => {
    if (!track.value) return;
    const startIndex = activeIndex.value;
    // the user takes over
    targetIndex.value = null;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag.value = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: track.value.scrollLeft,
      startIndex,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocity: 0,
      hasMoved: false
    };
  };

  const onPointermove = (event: PointerEvent) => {
    const current = drag.value;
    if (!track.value || current?.pointerId !== event.pointerId) return;

    const offset = event.clientX - current.startX;
    if (!current.hasMoved) {
      if (Math.abs(offset) < DRAG_THRESHOLD) return;
      current.hasMoved = true;
      isDragging.value = true;
      track.value.setPointerCapture(event.pointerId);
    }

    const elapsed = event.timeStamp - current.lastTime;
    if (elapsed > 0) {
      current.velocity = (event.clientX - current.lastX) / elapsed;
      current.lastX = event.clientX;
      current.lastTime = event.timeStamp;
    }
    track.value.scrollLeft = current.startScrollLeft - offset;
  };

  const onPointerup = (event: PointerEvent) => {
    const current = drag.value;
    if (!track.value || current?.pointerId !== event.pointerId) return;
    drag.value = null;
    if (!current.hasMoved) return;

    const offset = event.clientX - current.startX;
    // it was held still before being released
    const velocity =
      event.timeStamp - current.lastTime > 100
        ? 0
        : clamp(current.velocity, -MAX_FLICK_VELOCITY, MAX_FLICK_VELOCITY);
    let index = closestIndex(
      track.value.scrollLeft - velocity * FLICK_DURATION
    );
    if (
      index === current.startIndex &&
      Math.abs(offset) > SWIPE_THRESHOLD &&
      velocity * offset >= 0
    ) {
      index = clamp(index - Math.sign(offset), 0, slides().length - 1);
    }
    scrollToSlide(index);
    // after the target is set, so that it doesn't snap in between
    isDragging.value = false;
  };

  return {
    activeIndex,
    isDragging,
    isFree: computed(() => isDragging.value || targetIndex.value !== null),
    scrollToSlide,
    dragListeners: {
      pointerdown: onPointerdown,
      pointermove: onPointermove,
      pointerup: onPointerup,
      pointercancel: onPointerup,
      // the images of the slides would be dragged instead
      dragstart: (event: DragEvent) => event.preventDefault()
    }
  };
};
