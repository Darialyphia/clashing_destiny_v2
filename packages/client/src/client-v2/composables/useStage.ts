import type { InjectionKey } from 'vue';
import gsap from 'gsap';
import { usePreferredReducedMotion, useWindowSize } from '@vueuse/core';
import { clamp } from '@game/shared';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  usePlaySound,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';

export type Point = { x: number; y: number };

export type BurstOptions = Point & {
  colors: string[];
  count?: number;
  power?: number;
  /** 0 to spread all around, 1 to only go up */
  lift?: number;
};
export type FlowOptions = {
  from: Point;
  to: Point;
  colors: string[];
  count?: number;
};
/** filled in by the canvas once it is mounted */
export type Fx = {
  burst: (options: BurstOptions) => void;
  flow: (options: FlowOptions) => void;
};

/** the size the screens are designed for: everything scales with the window from there */
const DESIGN = { width: 1920, height: 1080 };

export const centerOf = (el: Element): Point => {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

/** What the screens are shown on: its scale, its effects and its sounds. */
const createStage = () => {
  const { width, height } = useWindowSize();
  const scale = computed(() =>
    clamp(
      Math.min(width.value / DESIGN.width, height.value / DESIGN.height),
      0.5,
      2
    )
  );
  // phones: the text can't shrink as much as the window, so less fits on a screen
  const isCompact = computed(() => height.value / scale.value < 950);

  // everything is laid out in rem: one font size scales it like a game screen
  const root = document.documentElement;
  watchEffect(() => {
    root.style.fontSize = `${16 * scale.value}px`;
  });
  // the current UI doesn't scale
  onScopeDispose(() => {
    root.style.fontSize = '';
  });

  const reducedMotion = usePreferredReducedMotion();
  const isMotionReduced = computed(() => reducedMotion.value === 'reduce');

  // --- sounds
  const playSound = usePlaySound();
  const hover = useSoundEffect('card-hover', {
    volume: 0.35,
    throttle: 50,
    rateVariance: 0.06
  });
  const press = useSoundEffect('select', { volume: 0.7 });

  // --- effects
  const fx = shallowRef<Fx>({ burst() {}, flow() {} });
  const element = shallowRef<HTMLElement | null>(null);
  const shake = (power = 1) => {
    if (!element.value || isMotionReduced.value) return;
    gsap.killTweensOf(element.value, 'x,y');
    gsap.fromTo(
      element.value,
      { x: () => gsap.utils.random(-6, 6) * power, y: 9 * power },
      {
        x: 0,
        y: 0,
        duration: 0.55,
        ease: 'elastic.out(1.4, 0.18)',
        clearProps: 'transform'
      }
    );
  };

  return {
    scale,
    isCompact,
    isMotionReduced,
    playSound,
    hover: () => hover.value?.play(),
    press: () => press.value?.play(),
    fx,
    element,
    shake
  };
};

export type Stage = ReturnType<typeof createStage>;
const STAGE_KEY = Symbol('client_v2_stage') as InjectionKey<Stage>;

/** Needs the user settings: call `provideUserSettings` before. */
export const provideStage = () => {
  const stage = createStage();
  provide(STAGE_KEY, stage);
  return stage;
};
export const useStage = () => useSafeInject(STAGE_KEY);
