import type { InjectionKey } from 'vue';
import type {
  VFXAnchor,
  VFXBeam,
  VFXDistortion,
  VFXLight,
  VFXSequence,
  VFXSprite,
  VFXStep
} from '@game/engine/src/game/systems/vfx.system';
import { preloadImage, sprites as sheets } from '@/assets';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { prepareDistortion } from './distortion';
import { FLOW, spot, type BattleFx } from './useBattleFx';
import { useBattleStage, type StagePoint } from './useBattleStage';
import { useStageBoxes } from './useDrag';

/** In milliseconds: how long a sequence waits for its images. It goes on without the ones that take longer. */
const LOADING = 400;
/** In milliseconds: lights that come on closer than that are one flash. */
const SAME_FLASH = 50;

/** What is playing. Places are from the top left corner of the board. */
export type ShownEffect = { key: number } & (
  | ({ type: 'sprite'; position: StagePoint } & VFXSprite)
  | ({ from: StagePoint; to: StagePoint } & VFXBeam)
  | ({ position: StagePoint } & VFXDistortion)
);
type NewEffect<T = ShownEffect> = T extends unknown ? Omit<T, 'key'> : never;
/** They light more than the board: their places are on the stage. */
export type ShownLight = VFXLight & {
  key: number;
  /** what plays on several things at once lights the board once, from the middle of them */
  places: StagePoint[];
  since: number;
};
/** The selector of the place of a card, nothing when it isn't on the board. */
export type FindCard = (cardId: string) => string | null;

const wait = (duration: number) =>
  new Promise<void>(resolve => window.setTimeout(resolve, duration));
type Animated = Pick<VFXSprite, 'sprite' | 'animation'>;
export const sheetOf = ({ sprite }: Pick<Animated, 'sprite'>) => `fx/${sprite}`;
const durationOf = (animated: Animated) => {
  const animation = sheets[sheetOf(animated)]?.animations[animated.animation];
  if (!animation) return 0;
  const { startFrame, endFrame, frameDuration } = animation;
  return (endFrame - startFrame + 1) * frameDuration;
};

/** Plays the sequences of effects that the game sends. */
const makeVfx = (fx: BattleFx) => {
  const { boxOf } = useStageBoxes();
  const shown = ref<ShownEffect[]>([]);
  const lights = ref<ShownLight[]>([]);
  const loading = new Map<string, Promise<void>>();
  let count = 0;

  const load = (sequence: VFXSequence) =>
    Promise.all(
      sequence.flat().map(step => {
        if (step.type === 'distortion') prepareDistortion(step.shape);
        if (!('sprite' in step)) return;
        const sheet = sheetOf(step);
        if (!sheets[sheet]) return;
        if (!loading.has(sheet)) {
          // it can be tried again the next time
          const image = preloadImage(sheet).catch(() => {
            loading.delete(sheet);
          });
          loading.set(sheet, image);
        }
        return loading.get(sheet);
      })
    );

  /** on the stage, nothing for what isn't on the board */
  const locate = (at: VFXAnchor, findCard: FindCard): StagePoint | null => {
    const selectorOf = () => {
      if (at === 'center') return '#board';
      return 'space' in at ? spot(at.space) : findCard(at.card);
    };
    const selector = selectorOf();
    return selector ? fx.pointOf(selector) : null;
  };
  const toBoard = ({ x, y }: StagePoint): StagePoint => {
    const { left, top } = boxOf(fx.find('#board')!);
    return { x: x - left, y: y - top };
  };

  const show = (effect: NewEffect) => {
    shown.value.push({ ...effect, key: ++count });
  };
  const light = (step: VFXLight, place: StagePoint) => {
    const since = performance.now();
    const same = lights.value.find(
      other =>
        !step.radius &&
        !other.radius &&
        other.color === step.color &&
        other.duration === step.duration &&
        since - other.since < SAME_FLASH
    );
    if (same) same.places.push(place);
    else {
      lights.value.push({ ...step, places: [place], since, key: ++count });
    }
  };

  /**
   * Gives what plays the step, nothing when its place isn't on the board.
   * Places are looked for right away: what the effect hits can be gone when its turn comes.
   */
  const prepare = (
    step: VFXStep,
    findCard: FindCard,
    onImpact: () => void
  ): (() => Promise<void> | void) | null => {
    switch (step.type) {
      case 'shakeScreen':
        return () => fx.shake(step.strength);
      case 'impact':
        return onImpact;
      case 'wait':
        return () => wait(step.duration);
    }

    if ('from' in step) {
      const from = locate(step.from, findCard);
      const to = locate(step.to, findCard);
      if (!from || !to) return null;
      if (step.type === 'particles') {
        return () => {
          fx.flow(from, to, step);
          return wait(FLOW);
        };
      }
      const path = { from: toBoard(from), to: toBoard(to) };
      return () => {
        show({ ...step, ...path });
        return wait(durationOf(step));
      };
    }

    const place = locate(step.at, findCard);
    if (!place) return null;
    if (step.type === 'particles') return () => fx.burst(place, step);
    if (step.type === 'light') {
      return () => {
        light(step, place);
        return wait(step.duration);
      };
    }
    const position = toBoard(place);
    return () => {
      show({ ...step, position });
      return wait(step.type === 'sprite' ? durationOf(step) : step.duration);
    };
  };

  return {
    shown,
    lights,
    remove: (key: number) => {
      shown.value = shown.value.filter(effect => effect.key !== key);
      lights.value = lights.value.filter(effect => effect.key !== key);
    },
    /** Gets the images of a sequence that is about to play. */
    load,
    /** Resolves when the effect hits: the rest of it goes on over what happens next. */
    play: async (sequence: VFXSequence, findCard: FindCard): Promise<void> => {
      if (fx.isCalm.value) return;
      await Promise.race([load(sequence), wait(LOADING)]);
      return new Promise((resolve, reject) => {
        const tracks = sequence.map(track =>
          track.map(step => prepare(step, findCard, resolve))
        );
        Promise.all(
          tracks.map(async track => {
            for (const playStep of track) await playStep?.();
          })
        ).then(() => resolve(), reject);
      });
    }
  };
};
export type Vfx = ReturnType<typeof makeVfx>;
const VFX_KEY = Symbol('vfx') as InjectionKey<Vfx>;

export const provideVfx = (fx: BattleFx) => {
  const vfx = makeVfx(fx);
  provide(VFX_KEY, vfx);
  return vfx;
};
export const useVfx = () => useSafeInject(VFX_KEY);

/** The effects are made for units that are drawn as large as them: it's the `sprite-scale` of BoardSpace. */
const SIZE = 1.5;
/** Screen pixels per pixel of the effects, from the scale of the units. */
export const useVfxPixel = (scale: () => number) => {
  const { unit } = useBattleStage();
  return computed(() => SIZE * scale() * unit.value);
};
