import { System } from '../../system';
import {
  GAME_EVENTS,
  GameNewSnapshotEvent,
  type GameEventName,
  type GameInputEvent,
  type GameStarEvent,
  type SerializedStarEvent
} from '../game.events';
import { GAME_PHASES } from '../game.enums';
import {
  GameSerializer,
  type SerializedOmniscientState,
  type SerializedPlayerState,
  type SnapshotDiff
} from './game-serializer';
import type { PatchBasedSnapshotDiff } from './patch-types';
import { hashEntities } from '../../utils/state-hash';
import type { Input } from '../../input/input';
import { BoardChangeTracker, type BoardChanges } from './board-changes';
import type { MinionSummonedEvent } from '../../card/events/minion.events';

// Re-export types for convenience
export type { SerializedOmniscientState, SerializedPlayerState, SnapshotDiff };
export type { PatchBasedSnapshotDiff };

export type GameStateSnapshot<T> =
  | {
      id: number;
      state: T;
      events: SerializedStarEvent[];
      kind: 'state';
      // hash of the full state's entities for the viewer of this snapshot, see hashEntities
      hash: string;
    }
  | {
      id: number;
      events: SerializedStarEvent[];
      kind: 'error';
    };

export class GameSnapshotSystem extends System<{ enabled: boolean }> {
  private isEnabled = true;
  private serializer!: GameSerializer;

  private playerCaches: Record<string, GameStateSnapshot<SerializedPlayerState>[]> = {
    omniscient: []
  };
  private omniscientCache: GameStateSnapshot<SerializedOmniscientState>[] = [];

  private eventsSinceLastSnapshot: GameStarEvent[] = [];

  private boardChangeTracker!: BoardChangeTracker;

  private boardChangesByEvent = new WeakMap<GameStarEvent, BoardChanges>();

  private nextId = 0;

  initialize({ enabled }: { enabled: boolean }): void {
    this.isEnabled = enabled;
    this.serializer = new GameSerializer(this.game);
    this.serializer.initialize();
    this.boardChangeTracker = new BoardChangeTracker(this.game);

    const ignoredEvents: GameEventName[] = [
      GAME_EVENTS.NEW_SNAPSHOT,
      GAME_EVENTS.FLUSHED,
      GAME_EVENTS.INPUT_END
    ];
    this.playerCaches[this.game.playerSystem.player1.id] = [];
    this.playerCaches[this.game.playerSystem.player2.id] = [];

    this.game.on(
      '*',
      event => {
        if (ignoredEvents.includes(event.data.eventName)) return;
        if (!this.isEnabled) return;
        this.eventsSinceLastSnapshot.push(event);
        this.trackBoardChanges(event);
      },
      100
    );
  }

  shutdown() {}

  // events are only serialized with the snapshot, once the board may have changed again:
  // what each one changed has to be read as it happens
  private trackBoardChanges(event: GameStarEvent) {
    const summoned =
      event.data.eventName === GAME_EVENTS.MINION_SUMMONED
        ? (event.data.event as MinionSummonedEvent).data.card
        : undefined;
    const changes = this.boardChangeTracker.next(summoned);
    if (changes) this.boardChangesByEvent.set(event, changes);
  }

  private serializeEvent(event: GameStarEvent) {
    const changes = this.boardChangesByEvent.get(event);
    return changes ? { ...event.serialize(), changes } : event.serialize();
  }

  /**
   * Drops the INPUT_START event of an input that got rejected during validation,
   * so clients don't get notified of an action that never happened.
   */
  discardInputStart(input: Input<any>) {
    this.eventsSinceLastSnapshot = this.eventsSinceLastSnapshot.filter(
      e =>
        e.data.eventName !== GAME_EVENTS.INPUT_START ||
        (e.data.event as GameInputEvent).data.input !== input
    );
  }

  getOmniscientSnapshotAt(index: number): GameStateSnapshot<SerializedOmniscientState> {
    const snapshot = this.omniscientCache[index];
    if (!snapshot) {
      throw new Error(`Gamestate snapshot unavailable for index ${index}`);
    }

    return snapshot;
  }

  getSnapshotForPlayerAt(
    playerId: string,
    index: number
  ): GameStateSnapshot<SerializedPlayerState> {
    const snapshot = this.playerCaches[playerId][index];
    if (!snapshot) {
      throw new Error(`Gamestate snapshot unavailable for index ${index}`);
    }

    return snapshot;
  }

  /**
   * Every event sent to the omniscient viewer since the start of the game, in order.
   * Lets a client that joins or resyncs mid-game rebuild what it missed, like the battle log.
   */
  getOmniscientEventLog(): SerializedStarEvent[] {
    return this.omniscientCache.flatMap(snapshot =>
      snapshot.kind === 'state' ? snapshot.events : []
    );
  }

  /**
   * Every event sent to this player since the start of the game, in order.
   */
  getEventLogForPlayer(playerId: string): SerializedStarEvent[] {
    return this.playerCaches[playerId].flatMap(snapshot =>
      snapshot.kind === 'state' ? snapshot.events : []
    );
  }

  getLatestOmniscientSnapshot(): GameStateSnapshot<SerializedOmniscientState> {
    return this.getOmniscientSnapshotAt(this.nextId - 1);
  }

  getLatestOmniscientDiffSnapshot(): GameStateSnapshot<SnapshotDiff> {
    const latestSnapshot = this.getLatestOmniscientSnapshot();
    if (latestSnapshot.kind === 'error') {
      return latestSnapshot;
    }

    if (this.nextId < 2) {
      return {
        ...latestSnapshot,
        state: {
          removedEntities: [],
          addedEntities: Object.keys(latestSnapshot.state.entities),
          ...latestSnapshot.state
        }
      };
    }
    const previousSnapshot = this.getOmniscientSnapshotAt(this.nextId - 2);

    return {
      ...latestSnapshot,
      state:
        previousSnapshot.kind === 'error'
          ? {
              ...latestSnapshot.state,
              removedEntities: [],
              addedEntities: Object.keys(latestSnapshot.state.entities)
            }
          : this.serializer.diffSnapshots(latestSnapshot.state, previousSnapshot.state)
    };
  }

  getOmniscientDiffSnapshotAt(index: number): GameStateSnapshot<SnapshotDiff> {
    const latestSnapshot = this.getOmniscientSnapshotAt(index);
    if (latestSnapshot.kind === 'error') {
      return latestSnapshot;
    }

    if (index < 1) {
      return {
        ...latestSnapshot,
        state: {
          removedEntities: [],
          addedEntities: Object.keys(latestSnapshot.state.entities),
          ...latestSnapshot.state
        }
      };
    }
    const previousSnapshot = this.getOmniscientSnapshotAt(index - 1);

    return {
      ...latestSnapshot,
      state:
        previousSnapshot.kind === 'error'
          ? {
              ...latestSnapshot.state,
              removedEntities: [],
              addedEntities: Object.keys(latestSnapshot.state.entities)
            }
          : this.serializer.diffSnapshots(latestSnapshot.state, previousSnapshot.state)
    };
  }

  getLatestSnapshotForPlayer(playerId: string): GameStateSnapshot<SerializedPlayerState> {
    return this.getSnapshotForPlayerAt(playerId, this.nextId - 1);
  }

  getLatestDiffSnapshotForPlayer(playerId: string): GameStateSnapshot<SnapshotDiff> {
    return this.getDiffSnapshotForPlayerAt(playerId, this.nextId - 1);
  }

  getDiffSnapshotForPlayerAt(
    playerId: string,
    index: number
  ): GameStateSnapshot<SnapshotDiff> {
    const latestSnapshot = this.getSnapshotForPlayerAt(playerId, index);
    if (latestSnapshot.kind === 'error') {
      return latestSnapshot;
    }

    if (index < 1) {
      return {
        ...latestSnapshot,
        state: {
          removedEntities: [],
          addedEntities: Object.keys(latestSnapshot.state.entities),
          ...latestSnapshot.state
        }
      };
    }
    const previousSnapshot = this.getSnapshotForPlayerAt(playerId, index - 1);
    return {
      ...latestSnapshot,
      state:
        previousSnapshot.kind === 'error'
          ? {
              ...latestSnapshot.state,
              removedEntities: [],
              addedEntities: Object.keys(latestSnapshot.state.entities)
            }
          : this.serializer.diffSnapshots(latestSnapshot.state, previousSnapshot.state)
    };
  }

  /**
   * Get the latest omniscient snapshot as a patch-based diff
   * This uses deep diffing for more granular updates
   */
  getLatestOmniscientPatchDiffSnapshot(): GameStateSnapshot<PatchBasedSnapshotDiff> {
    const latestSnapshot = this.getLatestOmniscientSnapshot();
    if (latestSnapshot.kind === 'error') {
      return latestSnapshot;
    }

    if (this.nextId < 2) {
      // First snapshot - all entities are "added"
      return {
        ...latestSnapshot,
        state: {
          entityPatches: {},
          addedEntities: latestSnapshot.state.entities,
          removedEntities: [],
          phase: latestSnapshot.state.phase,
          interaction: latestSnapshot.state.interaction,
          turn: latestSnapshot.state.turn,
          players: latestSnapshot.state.players,
          config: latestSnapshot.state.config,
          combat: latestSnapshot.state.combat,
          scoring: latestSnapshot.state.scoring,
          effectChain: latestSnapshot.state.effectChain
        }
      };
    }

    const previousSnapshot = this.getOmniscientSnapshotAt(this.nextId - 2);

    return {
      ...latestSnapshot,
      state:
        previousSnapshot.kind === 'error'
          ? {
              entityPatches: {},
              addedEntities: latestSnapshot.state.entities,
              removedEntities: [],
              phase: latestSnapshot.state.phase,
              interaction: latestSnapshot.state.interaction,
              turn: latestSnapshot.state.turn,
              players: latestSnapshot.state.players,
              config: latestSnapshot.state.config,
              combat: latestSnapshot.state.combat,
              scoring: latestSnapshot.state.scoring,
              effectChain: latestSnapshot.state.effectChain
            }
          : this.serializer.diffSnapshotsWithPatches(
              latestSnapshot.state,
              previousSnapshot.state
            )
    };
  }

  /**
   * Get a specific omniscient snapshot as a patch-based diff
   */
  getOmniscientPatchDiffSnapshotAt(
    index: number
  ): GameStateSnapshot<PatchBasedSnapshotDiff> {
    const latestSnapshot = this.getOmniscientSnapshotAt(index);
    if (latestSnapshot.kind === 'error') {
      return latestSnapshot;
    }

    if (index < 1) {
      return {
        ...latestSnapshot,
        state: {
          entityPatches: {},
          addedEntities: latestSnapshot.state.entities,
          removedEntities: [],
          phase: latestSnapshot.state.phase,
          interaction: latestSnapshot.state.interaction,
          turn: latestSnapshot.state.turn,
          players: latestSnapshot.state.players,
          config: latestSnapshot.state.config,
          combat: latestSnapshot.state.combat,
          scoring: latestSnapshot.state.scoring,
          effectChain: latestSnapshot.state.effectChain
        }
      };
    }

    const previousSnapshot = this.getOmniscientSnapshotAt(index - 1);

    return {
      ...latestSnapshot,
      state:
        previousSnapshot.kind === 'error'
          ? {
              entityPatches: {},
              addedEntities: latestSnapshot.state.entities,
              removedEntities: [],
              phase: latestSnapshot.state.phase,
              interaction: latestSnapshot.state.interaction,
              turn: latestSnapshot.state.turn,
              players: latestSnapshot.state.players,
              config: latestSnapshot.state.config,
              combat: latestSnapshot.state.combat,
              scoring: latestSnapshot.state.scoring,
              effectChain: latestSnapshot.state.effectChain
            }
          : this.serializer.diffSnapshotsWithPatches(
              latestSnapshot.state,
              previousSnapshot.state
            )
    };
  }

  /**
   * Every omniscient snapshot since the start of the game, as the patch-based diffs streamed to clients.
   */
  getAllOmniscientPatchDiffSnapshots(): GameStateSnapshot<PatchBasedSnapshotDiff>[] {
    // a snapshot's id is its index in the cache
    return this.omniscientCache.map((_, index) =>
      this.getOmniscientPatchDiffSnapshotAt(index)
    );
  }

  /**
   * Get the latest player snapshot as a patch-based diff
   */
  getLatestPatchDiffSnapshotForPlayer(
    playerId: string
  ): GameStateSnapshot<PatchBasedSnapshotDiff> {
    return this.getPlayerPatchDiffSnapshotAt(playerId, this.nextId - 1);
  }

  /**
   * Get a specific omniscient snapshot as a patch-based diff
   */
  getPlayerPatchDiffSnapshotAt(
    playerId: string,
    index: number
  ): GameStateSnapshot<PatchBasedSnapshotDiff> {
    const latestSnapshot = this.getSnapshotForPlayerAt(playerId, index);
    if (latestSnapshot.kind === 'error') {
      return latestSnapshot;
    }

    if (index < 1) {
      return {
        ...latestSnapshot,
        state: {
          entityPatches: {},
          addedEntities: latestSnapshot.state.entities,
          removedEntities: [],
          phase: latestSnapshot.state.phase,
          interaction: latestSnapshot.state.interaction,
          turn: latestSnapshot.state.turn,
          players: latestSnapshot.state.players,
          config: latestSnapshot.state.config,
          combat: latestSnapshot.state.combat,
          scoring: latestSnapshot.state.scoring,
          effectChain: latestSnapshot.state.effectChain
        }
      };
    }

    const previousSnapshot = this.getSnapshotForPlayerAt(playerId, index - 1);

    return {
      ...latestSnapshot,
      state:
        previousSnapshot.kind === 'error'
          ? {
              entityPatches: {},
              addedEntities: latestSnapshot.state.entities,
              removedEntities: [],
              phase: latestSnapshot.state.phase,
              interaction: latestSnapshot.state.interaction,
              turn: latestSnapshot.state.turn,
              players: latestSnapshot.state.players,
              config: latestSnapshot.state.config,
              combat: latestSnapshot.state.combat,
              scoring: latestSnapshot.state.scoring,
              effectChain: latestSnapshot.state.effectChain
            }
          : this.serializer.diffSnapshotsWithPatches(
              latestSnapshot.state,
              previousSnapshot.state
            )
    };
  }

  // the full current state, without recording a snapshot or notifying anyone
  serializeCurrentState(): SerializedOmniscientState {
    return this.serializer.serializeOmniscientState();
  }

  async takeSnapshot() {
    try {
      if (!this.isEnabled) return;

      const events = this.eventsSinceLastSnapshot
        // @ts-expect-error
        .toSorted((a, b) => (a.data.event.__id - b.data.event.__id) as unknown as number)
        .map((event: GameStarEvent) => this.serializeEvent(event));
      const previousId = this.nextId - 1;
      const id = this.nextId++;

      const omnisicientState = this.serializer.serializeOmniscientState();
      if (events.length === 0 && previousId > 0) {
        const previousSnapshot = this.getOmniscientSnapshotAt(previousId);
        if (previousSnapshot.kind === 'state') {
          const prevJSON = JSON.stringify(previousSnapshot.state);
          const currentJSON = JSON.stringify(omnisicientState);
          if (prevJSON === currentJSON) {
            this.nextId--;
            this.eventsSinceLastSnapshot = [];

            return;
          }
        }
      }

      this.omniscientCache.push({
        kind: 'state',
        id,
        events: events as any,
        state: omnisicientState,
        hash: hashEntities(omnisicientState.entities)
      });
      for (const player of this.game.playerSystem.players) {
        const playerState = this.serializer.serializePlayerState(
          player.id,
          this.eventsSinceLastSnapshot
        );
        this.playerCaches[player.id].push({
          kind: 'state',
          id,
          events: events as any,
          state: playerState,
          hash: hashEntities(playerState.entities)
        });
      }

      this.eventsSinceLastSnapshot = [];
      await this.game.emit(GAME_EVENTS.NEW_SNAPSHOT, new GameNewSnapshotEvent({ id }));
    } catch (err) {
      const idToRemove = this.nextId;
      Object.values(this.playerCaches).forEach(cache => {
        if (cache.at(-1)?.id === idToRemove) cache.pop();
      });
      if (this.omniscientCache.at(-1)?.id === idToRemove) this.omniscientCache.pop();

      this.eventsSinceLastSnapshot = [];
      this.nextId--;
      throw err;
    }
  }

  async takeErrorSnapshot() {
    if (!this.isEnabled) return;
    const id = this.nextId++;
    const events = this.eventsSinceLastSnapshot
      .filter(e => e.data.eventName === GAME_EVENTS.ERROR)
      .map(event => event.serialize()) as SerializedStarEvent[];

    const snapshot = {
      id,
      kind: 'error' as const,
      events,
      state: {
        config: this.game.config,
        entities: {},
        players: this.game.playerSystem.players.map(player => player.id),
        phase: {
          state: GAME_PHASES.GAME_END,
          ctx: {}
        },
        interaction: {
          ctx: {
            player: this.game.playerSystem.player1.id
          }
        }
      } as unknown as SerializedPlayerState
    };

    this.playerCaches[this.game.playerSystem.player1.id].push(snapshot);
    this.playerCaches[this.game.playerSystem.player2.id].push(snapshot);
    this.omniscientCache.push(snapshot);

    this.eventsSinceLastSnapshot = [];
    await this.game.emit(GAME_EVENTS.NEW_SNAPSHOT, new GameNewSnapshotEvent({ id }));
  }
}
