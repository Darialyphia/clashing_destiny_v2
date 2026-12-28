import type { InjectionKey } from 'vue';
import type {
  VFXAnchor,
  VFXSequence,
  VFXSprite,
  VFXStep,
  VFXTrack
} from '@game/engine/src/game/systems/vfx.system';
import { preloadImage, sprites as sheets } from '@/assets';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { spot, type BattleFx } from './useBattleFx';
import type { StagePoint } from './useBattleStage';
import { useStageBoxes } from './useDrag';

/** In milliseconds: how long a sequence waits for its images. It goes on without the ones that take longer. */
const LOADING = 400;

/** A sprite that is playing. */
export type ShownSprite = VFXSprite & {
  key: number;
  /** from the top left corner of the board */
  position: StagePoint;
};
/** The selector of the place of a card, nothing when it isn't on the board. */
export type FindCard = (cardId: string) => string | null;

const wait = (duration: number) =>
  new Promise<void>(resolve => window.setTimeout(resolve, duration));
export const sheetOf = ({ sprite }: Pick<VFXSprite, 'sprite'>) =>
  `fx/${sprite}`;
const durationOf = (sprite: VFXSprite) => {
  const animation = sheets[sheetOf(sprite)]?.animations[sprite.animation];
  if (!animation) return 0;
  const { startFrame, endFrame, frameDuration } = animation;
  return (endFrame - startFrame + 1) * frameDuration;
};

/** Plays the sequences of effects that the game sends. */
const makeVfx = (fx: BattleFx) => {
  const { boxOf } = useStageBoxes();
  const shown = ref<ShownSprite[]>([]);
  const loading = new Map<string, Promise<void>>();
  let count = 0;

  const load = (sequence: VFXSequence) =>
    Promise.all(
      sequence.flat().map(step => {
        if (step.type !== 'sprite') return;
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

  /** nothing for what isn't on the board */
  const locate = (at: VFXAnchor, findCard: FindCard): StagePoint | null => {
    const board = fx.find('#board');
    if (!board) return null;
    const selectorOf = () => {
      if (at === 'center') return '#board';
      return 'space' in at ? spot(at.space) : findCard(at.card);
    };
    const selector = selectorOf();
    const point = selector && fx.pointOf(selector);
    if (!point) return null;
    const { left, top } = boxOf(board);
    return { x: point.x - left, y: point.y - top };
  };

  const playStep = async (
    step: VFXStep,
    position: StagePoint | null,
    onImpact: () => void
  ) => {
    switch (step.type) {
      case 'sprite': {
        if (!position) return;
        shown.value.push({ ...step, position, key: ++count });
        return wait(durationOf(step));
      }
      case 'shakeScreen':
        return fx.shake(step.strength);
      case 'impact':
        return onImpact();
      case 'light':
        // not drawn yet: no card has one
        return wait(step.duration);
      case 'wait':
        return wait(step.duration);
    }
  };
  const playTrack = async (
    track: VFXTrack,
    positions: (StagePoint | null)[],
    onImpact: () => void
  ) => {
    for (const [index, step] of track.entries()) {
      await playStep(step, positions[index]!, onImpact);
    }
  };

  return {
    shown,
    remove: (key: number) => {
      shown.value = shown.value.filter(sprite => sprite.key !== key);
    },
    /** Gets the images of a sequence that is about to play. */
    load,
    /** Resolves when the effect hits: the rest of it goes on over what happens next. */
    play: async (sequence: VFXSequence, findCard: FindCard): Promise<void> => {
      if (fx.isCalm.value) return;
      await Promise.race([load(sequence), wait(LOADING)]);
      // all at once: what the effect hits can be gone before the end
      const positions = sequence.map(track =>
        track.map(step => ('at' in step ? locate(step.at, findCard) : null))
      );
      return new Promise((resolve, reject) => {
        Promise.all(
          sequence.map((track, index) =>
            playTrack(track, positions[index]!, resolve)
          )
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
