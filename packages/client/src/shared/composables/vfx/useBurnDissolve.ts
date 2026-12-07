/**
 * Drives a DissolveFilter: `play` sweeps `progress` from 0 to 1 over `duration` ms,
 * and resolves once the element is gone. `reset` brings it back whole.
 */
export const useBurnDissolve = () => {
  const filterId = `burn-dissolve-${useId()}`;
  const progress = ref(0);
  let frame = 0;
  let settle: (() => void) | undefined;

  const stop = () => {
    cancelAnimationFrame(frame);
    settle?.();
    settle = undefined;
  };

  const play = (duration: number) => {
    stop();
    return new Promise<void>(resolve => {
      settle = resolve;
      const startedAt = performance.now();
      const step = (now: number) => {
        progress.value = Math.min(1, (now - startedAt) / duration);
        if (progress.value < 1) {
          frame = requestAnimationFrame(step);
        } else {
          stop();
        }
      };
      frame = requestAnimationFrame(step);
    });
  };

  const reset = () => {
    stop();
    progress.value = 0;
  };

  onBeforeUnmount(stop);

  return { filterId, progress, play, reset };
};
