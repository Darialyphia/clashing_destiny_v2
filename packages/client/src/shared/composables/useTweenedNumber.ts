/**
 * Follows a number by counting up or down to it, and tells which way it last moved.
 * The first known value is shown at once: undefined means it is still loading.
 */
export const useTweenedNumber = (
  source: () => number | undefined,
  duration = 700
) => {
  const value = ref(source() ?? 0);
  const direction = ref<'up' | 'down' | null>(null);
  let frame = 0;
  let directionTimeout: ReturnType<typeof setTimeout> | undefined;

  watch(source, (to, previous) => {
    if (to === undefined) return;
    cancelAnimationFrame(frame);
    clearTimeout(directionTimeout);
    if (previous === undefined) {
      value.value = to;
      return;
    }
    const from = value.value;
    if (from === to) return;
    direction.value = to > from ? 'up' : 'down';
    directionTimeout = setTimeout(() => {
      direction.value = null;
    }, duration + 400);

    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      value.value = Math.round(from + (to - from) * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });

  onScopeDispose(() => {
    cancelAnimationFrame(frame);
    clearTimeout(directionTimeout);
  });

  return { value, direction };
};
