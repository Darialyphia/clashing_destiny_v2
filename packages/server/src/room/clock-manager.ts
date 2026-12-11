import { TypedEventEmitter } from '@game/engine/src/utils/typed-emitter';
import { Clock } from './clock';
import type { UserId } from '@game/api';

export type PlayerClockState = {
  max: number;
  remaining: number;
  isActive: boolean;
  isPenalized: boolean;
};

export type ClockState = Record<UserId, PlayerClockState>;

export const CLOCK_MANAGER_EVENTS = {
  TICK: 'tick',
  TIMEOUT: 'timeout',
  IDLE_LIMIT_REACHED: 'idleLimitReached'
} as const;

type ClockManagerEventMap = {
  // wrapped because the emitter stamps an __id on its payload, which must not reach the clients
  [CLOCK_MANAGER_EVENTS.TICK]: { clocks: ClockState };
  [CLOCK_MANAGER_EVENTS.TIMEOUT]: { playerId: string };
  [CLOCK_MANAGER_EVENTS.IDLE_LIMIT_REACHED]: { playerId: string };
};

export type ClockManagerOptions = {
  playerIds: string[];
  windowTime?: number;
  penaltyWindowTime?: number;
  idleLimit?: number;
};

const DEFAULT_WINDOW_TIME = 45 * 1000;
const DEFAULT_PENALTY_WINDOW_TIME = 15 * 1000;
const DEFAULT_IDLE_LIMIT = 120 * 1000;

type PlayerClock = {
  clock: Clock;
  // set when the player lets a window run out, cleared by any input: only affects the next window
  isPenalized: boolean;
  // time spent with a running clock since the player's last input
  idleTime: number;
  // when the clock last started running, or the last input while it ran
  idleSegmentStart: number | null;
};

/**
 * One clock per player, started for a fresh window each time they get to act:
 * - a window lasts 45s, or 15s once the player let one run out, until they send any input
 * - a player whose clock ran for 2m30 in total without them sending any input is reported as idle
 */
export class ClockManager {
  private playerClocks = new Map<string, PlayerClock>();
  private emitter = new TypedEventEmitter<ClockManagerEventMap>('parallel');
  private windowTime: number;
  private penaltyWindowTime: number;
  private idleLimit: number;

  constructor(private options: ClockManagerOptions) {
    this.windowTime = options.windowTime ?? DEFAULT_WINDOW_TIME;
    this.penaltyWindowTime = options.penaltyWindowTime ?? DEFAULT_PENALTY_WINDOW_TIME;
    this.idleLimit = options.idleLimit ?? DEFAULT_IDLE_LIMIT;
  }

  get on() {
    return this.emitter.on.bind(this.emitter);
  }

  initialize() {
    for (const playerId of this.options.playerIds) {
      this.playerClocks.set(playerId, this.createPlayerClock(playerId));
    }
  }

  shutdown() {
    this.playerClocks.forEach(({ clock }) => clock.shutdown());
    this.playerClocks.clear();
  }

  isRunning(playerId: string) {
    return this.playerClocks.get(playerId)?.clock.isRunning() ?? false;
  }

  startWindow(playerId: string) {
    const playerClock = this.playerClocks.get(playerId);
    if (!playerClock) return;

    this.stopClock(playerClock);
    playerClock.clock.reset(
      playerClock.isPenalized ? this.penaltyWindowTime : this.windowTime
    );
    playerClock.clock.start();
    playerClock.idleSegmentStart = performance.now();
    this.emitClocks();
  }

  stopClockForPlayer(playerId: string) {
    const playerClock = this.playerClocks.get(playerId);
    if (!playerClock) return;

    this.stopClock(playerClock);
    this.emitClocks();
  }

  recordPlayerInput(playerId: string) {
    const playerClock = this.playerClocks.get(playerId);
    if (!playerClock) return;

    playerClock.idleTime = 0;
    if (playerClock.idleSegmentStart !== null) {
      playerClock.idleSegmentStart = performance.now();
    }
    if (playerClock.isPenalized) {
      playerClock.isPenalized = false;
      this.emitClocks();
    }
  }

  get clockState(): ClockState {
    return Object.fromEntries(
      Array.from(this.playerClocks.entries()).map(([userId, playerClock]) => {
        const remaining = Math.round(playerClock.clock.getRemainingTime() / 1000);
        return [
          userId,
          {
            max: playerClock.clock.maxDuration / 1000,
            remaining,
            isActive: playerClock.clock.isRunning(),
            isPenalized: playerClock.isPenalized
          }
        ];
      })
    );
  }

  private createPlayerClock(playerId: string): PlayerClock {
    const playerClock: PlayerClock = {
      clock: new Clock(this.windowTime),
      isPenalized: false,
      idleTime: 0,
      idleSegmentStart: null
    };

    playerClock.clock.on('tick', () => this.emitClocks());
    playerClock.clock.on('timeout', async () => {
      this.stopClock(playerClock);
      playerClock.isPenalized = true;
      this.emitClocks();

      if (playerClock.idleTime >= this.idleLimit) {
        await this.emitter.emit(CLOCK_MANAGER_EVENTS.IDLE_LIMIT_REACHED, { playerId });
      } else {
        await this.emitter.emit(CLOCK_MANAGER_EVENTS.TIMEOUT, { playerId });
      }
    });

    return playerClock;
  }

  private stopClock(playerClock: PlayerClock) {
    playerClock.clock.stop();
    if (playerClock.idleSegmentStart !== null) {
      playerClock.idleTime += performance.now() - playerClock.idleSegmentStart;
      playerClock.idleSegmentStart = null;
    }
  }

  private emitClocks() {
    void this.emitter.emit(CLOCK_MANAGER_EVENTS.TICK, { clocks: this.clockState });
  }
}
