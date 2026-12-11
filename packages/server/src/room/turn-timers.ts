import type { Game } from '@game/engine/src/game/game';
import { GAME_EVENTS } from '@game/engine/src/game/game.events';
import { ClockManager, CLOCK_MANAGER_EVENTS, type ClockState } from './clock-manager';

export type TurnTimersOptions = {
  playerIds: string[];
  disabled: boolean;
};

/**
 * The players' turn timers, driven by the game state:
 * - only the active players' clocks run
 * - a player gets a fresh window each time they become active, at the start of each turn,
 *   and right after a timeout if they are still active
 * - a clock timeout is dispatched to the engine as an input
 * - a player idle for too long surrenders
 *
 * The window and idle rules themselves live in ClockManager.
 */
export class TurnTimers {
  private clockManager: ClockManager;

  private activePlayerIds = new Set<string>();

  constructor(
    private engine: Game,
    private options: TurnTimersOptions
  ) {
    this.clockManager = new ClockManager({ playerIds: options.playerIds });
  }

  onTick(cb: (state: ClockState) => void | Promise<void>) {
    return this.clockManager.on(CLOCK_MANAGER_EVENTS.TICK, ({ clocks }) => cb(clocks));
  }

  start() {
    if (this.options.disabled) return;

    this.clockManager.initialize();

    this.clockManager.on(CLOCK_MANAGER_EVENTS.TIMEOUT, async ({ playerId }) => {
      await this.engine.inputSystem.dispatch({
        type: 'interactionTimeout',
        payload: { playerId }
      });
    });

    this.clockManager.on(
      CLOCK_MANAGER_EVENTS.IDLE_LIMIT_REACHED,
      async ({ playerId }) => {
        await this.engine.inputSystem.dispatch({
          type: 'surrender',
          payload: { playerId }
        });
      }
    );

    // a timeout input that changes nothing produces no snapshot, but still flushes
    this.engine.on(GAME_EVENTS.NEW_SNAPSHOT, () => this.syncActivePlayerClocks());
    this.engine.on(GAME_EVENTS.FLUSHED, () => this.syncActivePlayerClocks());

    this.engine.on(GAME_EVENTS.TURN_START, () => {
      this.activePlayerIds.forEach(playerId =>
        this.clockManager.stopClockForPlayer(playerId)
      );
      this.activePlayerIds.clear();
      this.syncActivePlayerClocks();
    });

    this.syncActivePlayerClocks();
  }

  recordPlayerInput(playerId: string) {
    this.clockManager.recordPlayerInput(playerId);
  }

  shutdown() {
    this.clockManager.shutdown();
  }

  private syncActivePlayerClocks() {
    const nextActivePlayerIds = new Set(
      this.engine.activePlayers.map(player => player.id)
    );

    for (const playerId of this.activePlayerIds) {
      if (!nextActivePlayerIds.has(playerId)) {
        this.clockManager.stopClockForPlayer(playerId);
      }
    }

    for (const playerId of nextActivePlayerIds) {
      // a stopped clock on an active player is either a new activation or a timed out window
      if (!this.clockManager.isRunning(playerId)) {
        this.clockManager.startWindow(playerId);
      }
    }

    this.activePlayerIds = nextActivePlayerIds;
  }
}
