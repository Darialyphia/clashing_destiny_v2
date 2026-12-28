import type { EmptyObject, Point, Values } from '@game/shared';
import { System } from '../../system';
import { TypedSerializableEvent } from '../../utils/typed-emitter';

/**
 * Where an effect is played. The engine doesn't know where things are on screen:
 * each player sees the board from their own side.
 */
export type VFXAnchor =
  | { card: string }
  | { space: string }
  /** the center of the board */
  | 'center';

export type VFXSprite = {
  /** file name in the client's `assets/fx` folder, without its extension */
  sprite: string;
  /** the tag of the animation to play in that file */
  animation: string;
  /** from the center of the anchor, in pixels. A positive y goes up */
  offset?: Point;
  /** hex color the sprite is multiplied by */
  tint?: string;
  flipX?: boolean;
  flipY?: boolean;
  /** clockwise, in degrees, applied after the flips */
  rotation?: number;
  /** plays the animation backwards */
  reverse?: boolean;
  /** adds its light to what is under it instead of covering it */
  additive?: boolean;
  /** drawn under the anchor instead of over it */
  behind?: boolean;
};

/** Durations are in milliseconds. */
export type VFXStep =
  /** lasts as long as its animation */
  | ({ type: 'sprite'; at: VFXAnchor } & VFXSprite)
  | {
      type: 'light';
      at: VFXAnchor;
      color: string;
      radius: number;
      duration: number;
    }
  | { type: 'shakeScreen'; strength: number }
  | { type: 'wait'; duration: number }
  /**
   * The moment the effect hits: the client goes on with what the card does, and the rest of the sequence
   * plays over it. Without one, it waits for the end of the sequence.
   */
  | { type: 'impact' };

/** Its steps are played one after the other. */
export type VFXTrack = VFXStep[];

/** Its tracks are played at the same time. */
export type VFXSequence = VFXTrack[];

export const VFX_EVENTS = {
  VFX_PLAY_SEQUENCE: 'vfx.play_sequence'
} as const;
export type VFXEvent = Values<typeof VFX_EVENTS>;

export type VFXEventMap = {
  [VFX_EVENTS.VFX_PLAY_SEQUENCE]: VFXPlaySequenceEvent;
};

export class VFXSystem extends System<EmptyObject> {
  initialize(): void {}

  shutdown() {}

  /**
   * `getSequence` is not called in the simulations of the AI:
   * it must only read the game, never change it or use its RNG.
   */
  async playSequence(getSequence: () => VFXSequence) {
    if (this.game.isSimulation) return;

    await this.game.emit(
      VFX_EVENTS.VFX_PLAY_SEQUENCE,
      new VFXPlaySequenceEvent({ sequence: getSequence() })
    );
  }
}

export class VFXPlaySequenceEvent extends TypedSerializableEvent<
  { sequence: VFXSequence },
  { sequence: VFXSequence }
> {
  serialize() {
    return { sequence: this.data.sequence };
  }
}
