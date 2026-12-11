import { getReplayEventsUntil, getReplayStateAt, type GameReplay } from '../game/replay';
import type {
  GameClient,
  NetworkAdapter,
  OnSnapshotUpdateCallback,
  ResyncPayload
} from './client';

// pause between two snapshots while playing automatically, so the viewer can follow each one
export const REPLAY_STEP_DELAY_MS = 1250;

export type ReplayPlayerOptions = {
  // defaults to REPLAY_STEP_DELAY_MS
  stepDelayMs?: number;
};

/**
 * Plays a replay back in a game client, one snapshot at a time:
 * the next snapshot is only sent once the client has finished processing the previous one,
 * and, while playing automatically, after a short delay.
 *
 * The client must be created with this player's network adapter, as a spectator.
 */
export class ReplayPlayer {
  // index of the last snapshot sent to the client
  private _cursor = 0;

  private _isPlaying = false;

  private client: GameClient | null = null;

  private sendToClient: OnSnapshotUpdateCallback | null = null;

  // every change to the client goes through this chain, so they never overlap
  private lock: Promise<unknown> = Promise.resolve();

  private isLoopRunning = false;

  private listeners = new Set<() => void>();

  private readonly stepDelayMs: number;

  readonly networkAdapter: NetworkAdapter = {
    // nobody plays in a replay
    dispatch: () => {},
    subscribe: cb => {
      this.sendToClient = cb;
    },
    resync: async () => this.fullStateAt(this._cursor)
  };

  constructor(
    readonly replay: GameReplay,
    options: ReplayPlayerOptions = {}
  ) {
    if (!replay.snapshots.length) {
      throw new Error('Cannot play an empty replay');
    }
    this.stepDelayMs = options.stepDelayMs ?? REPLAY_STEP_DELAY_MS;
  }

  get cursor() {
    return this._cursor;
  }

  get isPlaying() {
    return this._isPlaying;
  }

  get snapshotCount() {
    return this.replay.snapshots.length;
  }

  get isAtEnd() {
    return this._cursor >= this.snapshotCount - 1;
  }

  get isAtStart() {
    return this._cursor === 0;
  }

  // called whenever the cursor or the playing state change
  onChange(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  // shows the first snapshot in the client, paused
  async initialize(client: GameClient) {
    this.client = client;
    await this.exclusive(() => this.showStart());
  }

  play() {
    if (this._isPlaying || this.isAtEnd) return;
    this._isPlaying = true;
    this.notify();
    void this.runLoop();
  }

  // the snapshot being processed still finishes
  pause() {
    if (!this._isPlaying) return;
    this._isPlaying = false;
    this.notify();
  }

  // only while paused, so it can't race the playback
  async stepForward() {
    if (this._isPlaying) return;
    await this.exclusive(() => this.sendNext());
  }

  // keeps playing from the start if it was playing
  async rewind() {
    await this.exclusive(() => this.showStart());
    if (this._isPlaying) void this.runLoop();
  }

  private async runLoop() {
    if (this.isLoopRunning) return;
    this.isLoopRunning = true;
    try {
      while (this._isPlaying && !this.isAtEnd) {
        await this.waitBeforeNextStep();
        // paused during the delay
        if (!this._isPlaying) break;
        await this.exclusive(() => this.sendNext());
      }
    } finally {
      this.isLoopRunning = false;
    }
    if (this.isAtEnd) this.pause();
  }

  private waitBeforeNextStep() {
    if (this.stepDelayMs <= 0) return Promise.resolve();
    return new Promise<void>(resolve => setTimeout(resolve, this.stepDelayMs));
  }

  private async sendNext() {
    if (this.isAtEnd || !this.sendToClient) return;
    // moved first: a client that resyncs while processing it must get this snapshot's state
    this._cursor++;
    this.notify();
    await this.sendToClient(this.replay.snapshots[this._cursor]);
  }

  private async showStart() {
    if (!this.client) {
      throw new Error('The replay player is not initialized');
    }
    this._cursor = 0;
    this.notify();
    const { snapshot, history, events } = this.fullStateAt(0);
    await this.client.initialize(snapshot, history, events);
  }

  private fullStateAt(index: number): ResyncPayload {
    return {
      snapshot: getReplayStateAt(this.replay, index),
      history: [],
      // like the game server's event log, so the battle log is rebuilt up to this snapshot
      events: getReplayEventsUntil(this.replay, index)
    };
  }

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.lock.then(fn);
    // a failed step must not block the next ones
    this.lock = result.catch(() => undefined);
    return result;
  }

  private notify() {
    this.listeners.forEach(cb => cb());
  }
}
