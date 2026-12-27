import type { InjectionKey } from 'vue';
import { usePreferredReducedMotion } from '@vueuse/core';
import { shakeScreen } from '@/game/composables/useScreenShake';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { useBattleStage, type StagePoint } from './useBattleStage';
import { useStageBoxes } from './useDrag';

export type Burst = {
  colors: string[];
  count?: number;
  /** how far they go */
  power?: number;
  /** 0 to spread all around, 1 to only go up */
  lift?: number;
  /** 1 for sparks that fall, 0 for dust that hangs in the air */
  weight?: number;
  /** in units: how far from the point they start, on both axes */
  spread?: { x: number; y: number };
};
export type Flow = { colors: string[]; count?: number };
/** Filled in by the canvas once it's there. */
export type Particles = {
  burst: (at: StagePoint, options: Burst) => void;
  flow: (from: StagePoint, to: StagePoint, options: Flow) => void;
};

/** What particles are made of, by what happens. */
export const SPARKS = {
  dust: ['#cdb9a5', '#9b8798', '#6f5d72'],
  hit: ['#ffffff', '#ffe9a8', '#ffb347', '#ff6d3d'],
  fire: ['#fff3b8', '#ffc14d', '#ff7a2f', '#d8342c'],
  heal: ['#f0ffd9', '#9dff9b', '#4fdc7c'],
  boost: ['#ffffff', '#a5f3ff', '#5cc8ff'],
  gold: ['#fffbe0', '#ffe066', '#ffb52e'],
  death: ['#ffb347', '#ff6d3d', '#5b3f7a', '#2d2140', '#17111f']
};

/** In milliseconds: from the start of a flow until the first of its sparks is there. */
export const FLOW = 420;

type Place = Element | StagePoint | string;

/** The effects over the board. Places are elements, selectors, or points of the stage. */
const makeBattleFx = () => {
  const { element: stage, unit, isPhone } = useBattleStage();
  const { boxOf } = useStageBoxes();
  const motion = usePreferredReducedMotion();
  const isCalm = computed(() => motion.value === 'reduce');
  const particles = shallowRef<Particles | null>(null);

  const find = (selector: string) =>
    stage.value?.querySelector<HTMLElement>(selector) ?? null;
  const pointOf = (place: Place): StagePoint | null => {
    if (typeof place !== 'string' && !(place instanceof Element)) return place;
    const element = typeof place === 'string' ? find(place) : place;
    return element && boxOf(element).center;
  };

  return {
    particles,
    isCalm,
    find,
    pointOf,
    burst: (place: Place, options: Burst) => {
      const at = pointOf(place);
      if (at && !isCalm.value) particles.value?.burst(at, options);
    },
    flow: (from: Place, to: Place, options: Flow) => {
      const [start, end] = [pointOf(from), pointOf(to)];
      if (start && end && !isCalm.value) {
        particles.value?.flow(start, end, options);
      }
    },
    /** `strength` is in pixels of a 1080p screen */
    shake: (strength: number) =>
      shakeScreen(strength * unit.value * (isPhone.value ? 0.45 : 1)),
    animate: (
      element: Element | null | undefined,
      keyframes: Keyframe[],
      options: KeyframeAnimationOptions
    ) => {
      if (!isCalm.value) element?.animate(keyframes, options);
    }
  };
};

export type BattleFx = ReturnType<typeof makeBattleFx>;
const FX_KEY = Symbol('battle_fx') as InjectionKey<BattleFx>;

export const provideBattleFx = () => {
  const fx = makeBattleFx();
  provide(FX_KEY, fx);
  return fx;
};
export const useBattleFx = () => useSafeInject(FX_KEY);

/** the place of something of the board, by the id it can be dropped on */
export const spot = (id: string) => `[data-drop="${id}"]`;
