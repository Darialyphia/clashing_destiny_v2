import type { InjectionKey, Ref } from 'vue';
import gsap from 'gsap';
import {
  useEventListener,
  usePreferredReducedMotion,
  useWindowSize
} from '@vueuse/core';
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

type StageOptions = {
  /** false over the board, which doesn't scale: `--rem` is then the unit to use instead of `rem` */
  isRootScaled: boolean;
};

/** What the screens are shown on: its scale, its effects and its sounds. */
const createStage = ({ isRootScaled }: StageOptions) => {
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
  const rem = computed(() => `${16 * scale.value}px`);
  if (isRootScaled) {
    const root = document.documentElement;
    watchEffect(() => {
      root.style.fontSize = rem.value;
    });
    // the current UI doesn't scale
    onScopeDispose(() => {
      root.style.fontSize = '';
    });
  }

  const reducedMotion = usePreferredReducedMotion();
  const isMotionReduced = computed(() => reducedMotion.value === 'reduce');

  // --- sounds
  const playSound = usePlaySound();
  const hover = useSoundEffect('card-hover', {
    volume: 0.35,
    throttle: 150,
    rateVariance: 0.08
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
    rem,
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
export const provideStage = (
  options: StageOptions = { isRootScaled: true }
) => {
  const stage = createStage(options);
  provide(STAGE_KEY, stage);
  return stage;
};
export const useStage = () => useSafeInject(STAGE_KEY);

const CONTROLS = 'button:not(:disabled), a';
/** Connects the stage to its elements once they are there: every control gets its hover and press sounds from here. */
export const mountStage = (
  { element, fx, hover, press }: Stage,
  root: Readonly<Ref<HTMLElement | null>>,
  fxCanvas: Readonly<Ref<Fx | null>>
) => {
  onMounted(() => {
    element.value = root.value;
    fx.value = {
      burst: options => fxCanvas.value?.burst(options),
      flow: options => fxCanvas.value?.flow(options)
    };
  });

  let hovered: Element | null = null;
  useEventListener(root, 'pointerover', (e: PointerEvent) => {
    const control = (e.target as Element).closest(CONTROLS);
    if (control && control !== hovered && e.pointerType === 'mouse') hover();
    hovered = control;
  });
  useEventListener(root, 'pointerdown', (e: PointerEvent) => {
    if ((e.target as Element).closest(CONTROLS)) press();
  });
};
