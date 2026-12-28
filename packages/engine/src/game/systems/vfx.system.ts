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
/** Where an effect that stays in one place is played. */
export type VFXPlace = { at: VFXAnchor };
/** What an effect that goes from one place to another links. */
export type VFXPath = { from: VFXAnchor; to: VFXAnchor };

/** Distances are in pixels of the sprites, whatever the size they are drawn at. Durations are in milliseconds. */
export type VFXSprite = {
  /** file name in the client's `assets/fx` folder, without its extension */
  sprite: string;
  /** the tag of the animation to play in that file */
  animation: string;
  /** from the center of the anchor. A positive y goes up */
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

/** A flash that colors what it reaches. */
export type VFXLight = {
  type: 'light';
  /** in hex */
  color: string;
  duration: number;
  /** the whole board without one */
  radius?: number;
};

/** A sprite stretched from one place to the other. It has to be drawn from left to right. */
export type VFXBeam = { type: 'beam' } & Pick<
  VFXSprite,
  'sprite' | 'animation' | 'tint' | 'reverse' | 'additive'
>;

/** Sparks that burst out of a place, or fly from one to the other. */
export type VFXParticles = {
  type: 'particles';
  /** in hex: each spark has one of them */
  colors: string[];
  count?: number;
};

/** Bends the image of the board. Only the browsers made from Chromium can: the others show its outline. */
export type VFXDistortion = {
  type: 'distortion';
  /** something that spins, a ring that spreads or a sphere */
  shape: 'vortex' | 'shockwave' | 'bubble';
  radius: number;
  duration: number;
  /** in hex */
  color?: string;
  /** from the center of the anchor. A positive y goes up */
  offset?: Point;
};

export type VFXStep =
  /** lasts as long as its animation */
  | ({ type: 'sprite' } & VFXPlace & VFXSprite)
  | (VFXPlace & VFXLight)
  /** lasts as long as its animation */
  | (VFXPath & VFXBeam)
  /** the next step doesn't wait for a burst, but it does for what flies to a place */
  | ((VFXPlace | VFXPath) & VFXParticles)
  | (VFXPlace & VFXDistortion)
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
