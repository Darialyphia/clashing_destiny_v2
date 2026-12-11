/**
 * Shakes the board camera: a hit, a death or a heavy card landing jolts the world, not the UI.
 * There is one camera on the screen at a time: it registers its element with `useScreenShakeTarget`,
 * and any fx calls `shakeScreen` without having to reach it.
 */

let target: HTMLElement | null = null;
let current: {
  animation: Animation;
  strength: number;
  startedAt: number;
  duration: number;
} | null = null;

const isMotionReduced = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** The strength the shake playing now still has, fading out linearly. */
const remainingStrength = (now: number) => {
  if (!current) return 0;
  const progress = (now - current.startedAt) / current.duration;
  return progress >= 1 ? 0 : current.strength * (1 - progress);
};

/**
 * Shakes the camera by up to `strength` pixels, settling over `duration` ms.
 * A weaker shake never cuts a stronger one short.
 */
export const shakeScreen = (strength: number, duration?: number) => {
  if (!target || strength <= 0 || isMotionReduced()) return;
  const now = performance.now();
  if (remainingStrength(now) >= strength) return;
  current?.animation.cancel();

  const total = duration ?? 220 + strength * 30;
  // one jolt every ~30ms, each roughly opposite the last, shrinking as it settles
  const steps = Math.max(6, Math.round(total / 30));
  let angle = Math.random() * Math.PI * 2;
  const keyframes: Keyframe[] = [{ translate: '0px 0px' }];
  for (let step = 1; step < steps; step++) {
    const falloff = (1 - step / steps) ** 2;
    angle += Math.PI + (Math.random() - 0.5) * (Math.PI / 1.5);
    const x = Math.cos(angle) * strength * falloff;
    // a board is wider than tall: it reads better shaken a bit more sideways
    const y = Math.sin(angle) * strength * falloff * 0.75;
    keyframes.push({ translate: `${x.toFixed(2)}px ${y.toFixed(2)}px` });
  }
  keyframes.push({ translate: '0px 0px' });

  const animation = target.animate(keyframes, {
    duration: total,
    easing: 'linear'
  });
  const shake = { animation, strength, startedAt: now, duration: total };
  current = shake;
  animation.finished
    .catch(() => {})
    .finally(() => {
      if (current === shake) current = null;
    });
};

/** Registers the element `shakeScreen` moves, for as long as the calling component lives. */
export const useScreenShakeTarget = (
  element: Readonly<Ref<HTMLElement | null>>
) => {
  watch(
    element,
    (el, previous) => {
      if (previous && target === previous) {
        current?.animation.cancel();
        current = null;
        target = null;
      }
      if (el) target = el;
    },
    { immediate: true }
  );

  onUnmounted(() => {
    if (target !== element.value) return;
    current?.animation.cancel();
    current = null;
    target = null;
  });
};

/** How hard a hit of `amount` damage shakes the camera. */
export const damageShakeStrength = (amount: number) =>
  amount > 0 ? Math.min(10, 2 + amount * 1.3) : 0;

/** How hard a card of `manaCost` lands. */
export const landingShakeStrength = (manaCost: number) =>
  Math.min(8, 2 + Math.max(0, manaCost) * 0.7);
