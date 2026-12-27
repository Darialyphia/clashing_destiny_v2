import { objectEntries, type Values } from '@game/shared';
import {
  type GameEventMap,
  type SerializedStarEvent,
  GAME_EVENTS
} from '../../game/game.events';
import { TypedEventEmitter } from '../../utils/typed-emitter';

export type PreFXEvent<T extends keyof GameEventMap> = `pre_${T}`;
export type PreFXEventKey<T extends keyof typeof GAME_EVENTS> = `PRE_${T}`;
export type PreFxEventRecord = {
  [Key in keyof typeof GAME_EVENTS as PreFXEventKey<Key>]: PreFXEvent<
    (typeof GAME_EVENTS)[Key]
  >;
};

const makePreFxEvents = () =>
  Object.fromEntries(
    objectEntries(GAME_EVENTS).map(([key, value]) => [`PRE_${key}`, `pre_${value}`])
  ) as PreFxEventRecord;

export const FX_EVENTS = {
  ...GAME_EVENTS,
  ...makePreFxEvents()
} as const;

export type FXEvent = Values<typeof FX_EVENTS>;

export type FXEventName = keyof GameEventMap | PreFXEvent<keyof GameEventMap>;

type SerializedEvent<T extends keyof GameEventMap> = ReturnType<
  GameEventMap[T]['serialize']
>;

export type FXEventMap = {
  [Key in FXEventName]: Key extends PreFXEvent<infer U>
    ? SerializedEvent<U>
    : Key extends keyof GameEventMap
      ? SerializedEvent<Key>
      : never;
};

export class FxController {
  private emitter = new TypedEventEmitter<FXEventMap>('parallel');

  private _isPlaying = false;

  private _isSkipping = false;

  private _upcoming: SerializedStarEvent[] = [];

  private held: Promise<unknown>[] = [];

  /**
   * Checked at the start of every snapshot: when it returns true, the snapshot's fx are skipped.
   * Browsers pause animations and timers in a hidden tab, so the client sets it to skip them there:
   * waiting for them would leave the player to sit through them, clock running, when they come back.
   */
  skipWhen: () => boolean = () => false;

  /**
   * Whether the current snapshot's fx are skipped. Listeners that only animate or play sounds return at once,
   * the others (opening a modal, ending the game...) still run.
   * It is decided for a whole snapshot, so an fx started by one of its events also ends with it.
   */
  get isSkipping() {
    return this._isSkipping;
  }

  get isPlaying() {
    return this._isPlaying;
  }

  /**
   * The events of the current snapshot that have not played yet, in order.
   * Lets an fx show together what the rules resolve one after the other, like both blows of a fight.
   */
  get upcoming() {
    return this._upcoming;
  }

  beginSnapshot(events: SerializedStarEvent[]) {
    this._isSkipping = this.skipWhen();
    this._upcoming = [...events];
  }

  endSnapshot() {
    this._isSkipping = false;
    this._upcoming = [];
  }

  /**
   * Keeps the current snapshot from ending until the promise settles, without delaying its next events:
   * for an fx that overlaps them, but still needs what it animates to be there.
   */
  hold(promise: Promise<unknown>) {
    this.held.push(promise);
  }

  async waitForHeld() {
    const held = this.held;
    this.held = [];
    await Promise.allSettled(held);
  }

  get on() {
    return this.emitter.on.bind(this.emitter);
  }

  get once() {
    return this.emitter.once.bind(this.emitter);
  }

  get off() {
    return this.emitter.off.bind(this.emitter);
  }

  async emit(eventName: keyof GameEventMap, event: FXEventMap[FXEventName]) {
    this._isPlaying = true;
    this._upcoming.shift();
    await this.emitter.emit(`pre_${eventName}`, event as any);
    // console.log('[FX] emitting fx event', eventName);
    await this.emitter.emit(eventName, event as any);
    this._isPlaying = false;
  }
}
