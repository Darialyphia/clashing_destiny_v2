import type { BetterOmit } from '@game/shared';
import { ENGINE_VERSION } from '../engine-version';
import { PatchApplier } from '../client/patch-applier';
import { hashEntities } from '../utils/state-hash';
import type { Config } from '../config';
import type { Game, GameOptions } from './game';
import type { SerializedStarEvent } from './game.events';
import type {
  GameStateSnapshot,
  SerializedOmniscientState
} from './systems/game-snapshot.system';
import type { PatchBasedSnapshotDiff } from './systems/patch-types';

/**
 * The recording of a finished game, played back from its omniscient snapshots.
 */
export type GameReplay = {
  // the ENGINE_VERSION that recorded it
  engineVersion: string;
  gameId: string;
  initialState: BetterOmit<GameOptions, 'history' | 'scripts'>;
  // the first one holds every entity, each next one is a patch over the previous one
  snapshots: GameStateSnapshot<PatchBasedSnapshotDiff>[];
};

export const createGameReplay = (game: Game): GameReplay => {
  // the history is left out: snapshots are what a replay plays back.
  // Scripts are left out as they are functions
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { history, scripts, ...initialState } = game.options;

  return {
    engineVersion: ENGINE_VERSION,
    gameId: game.id,
    initialState,
    snapshots: game.snapshotSystem.getAllOmniscientPatchDiffSnapshots()
  };
};

const majorVersion = (version: string) => {
  const match = /^(\d+)\.\d+\.\d+$/.exec(version);
  return match ? Number(match[1]) : null;
};

// whether this engine can play back a replay recorded by the given engine version
export const isReplayCompatible = (engineVersion: string) => {
  const major = majorVersion(engineVersion);
  return major !== null && major === majorVersion(ENGINE_VERSION);
};

const patchApplier = new PatchApplier();

/**
 * The full state of the game at a snapshot of the replay, rebuilt by applying the patches
 * of every snapshot up to it.
 */
export const getReplayStateAt = (
  replay: GameReplay,
  index: number
): GameStateSnapshot<SerializedOmniscientState> => {
  const target = replay.snapshots[index];
  if (!target) {
    throw new Error(`Replay snapshot unavailable for index ${index}`);
  }

  let state = null as SerializedOmniscientState | null;
  for (const snapshot of replay.snapshots.slice(0, index + 1)) {
    // an error snapshot changes nothing
    if (snapshot.kind === 'error') continue;

    const { entityPatches, addedEntities, removedEntities, config, ...rest } =
      snapshot.state;
    const entities: SerializedOmniscientState['entities'] = { ...state?.entities };
    for (const [id, patches] of Object.entries(entityPatches)) {
      if (entities[id]) {
        entities[id] = patchApplier.applyPatches(entities[id], patches);
      }
    }
    Object.assign(entities, addedEntities);
    removedEntities.forEach(id => {
      delete entities[id];
    });

    state = {
      ...rest,
      entities,
      config: { ...state?.config, ...config } as Config
    };
  }

  if (!state) {
    throw new Error(`Replay has no state up to index ${index}`);
  }

  return {
    kind: 'state',
    id: target.id,
    state,
    events: target.events,
    hash: hashEntities(state.entities)
  };
};

/**
 * Every event of the replay up to a snapshot, included, in order.
 */
export const getReplayEventsUntil = (
  replay: GameReplay,
  index: number
): SerializedStarEvent[] =>
  replay.snapshots.slice(0, index + 1).flatMap(snapshot => snapshot.events);
