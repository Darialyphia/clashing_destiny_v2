import type { BetterOmit } from '@game/shared';
import { ENGINE_VERSION } from '../engine-version';
import type { Game, GameOptions } from './game';
import type { GameStateSnapshot } from './systems/game-snapshot.system';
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
