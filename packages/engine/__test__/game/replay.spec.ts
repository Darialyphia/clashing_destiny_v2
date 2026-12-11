import { assert, describe, expect, it } from 'vitest';
import { GAME_EVENTS } from '../../src/game/game.events';
import { GAME_PHASES } from '../../src/game/game.enums';
import {
  createGameReplay,
  getReplayStateAt,
  isReplayCompatible,
  type GameReplay
} from '../../src/game/replay';
import { ENGINE_VERSION } from '../../src/engine-version';
import { playReplayGame, setupReplayGame } from '../helpers/replay-game';

describe('createGameReplay', () => {
  it('records the engine version that recorded it', async () => {
    const game = await setupReplayGame();

    expect(createGameReplay(game).engineVersion).toBe(ENGINE_VERSION);
  });

  it('records the game options without the history', async () => {
    const game = await setupReplayGame();

    const replay = createGameReplay(game);

    expect(replay.gameId).toBe('replay-test');
    expect(replay.initialState.rngSeed).toBe('replay-seed');
    expect(replay.initialState).not.toHaveProperty('history');
  });

  it('holds every snapshot in order, the first one adding every entity', async () => {
    const game = await setupReplayGame();
    await game.dispatch({ type: 'surrender', payload: { playerId: 'p1' } });

    const { snapshots } = createGameReplay(game);
    const first = snapshots[0];
    const initialState = game.snapshotSystem.getOmniscientSnapshotAt(0);
    assert(first.kind === 'state' && initialState.kind === 'state');

    expect(snapshots.length).toBeGreaterThan(1);
    expect(snapshots.map(s => s.id)).toEqual(snapshots.map((_, i) => i));
    expect(first.state.addedEntities).toEqual(initialState.state.entities);
  });

  // the game server builds the replay as soon as the snapshot announcing the game over is recorded
  it('ends on the game end state when built from the snapshot announcing the game over', async () => {
    const game = await setupReplayGame();
    let replay: GameReplay | undefined;
    game.on(GAME_EVENTS.NEW_SNAPSHOT, event => {
      const snapshot = game.snapshotSystem.getOmniscientSnapshotAt(event.data.id);
      if (snapshot.events.some(e => e.eventName === GAME_EVENTS.GAME_OVER)) {
        replay ??= createGameReplay(game);
      }
    });

    await game.dispatch({ type: 'surrender', payload: { playerId: 'p1' } });

    const last = replay!.snapshots.at(-1)!;
    assert(last.kind === 'state');
    expect(last.state.phase.state).toBe(GAME_PHASES.GAME_END);
    expect(last.events.map(e => e.eventName)).toContain(GAME_EVENTS.GAME_OVER);
  });
});

describe('getReplayStateAt', () => {
  it('rebuilds the full state the engine had at every snapshot', async () => {
    const game = await setupReplayGame();
    await playReplayGame(game);
    const replay = createGameReplay(game);
    const hasPatches = replay.snapshots.some(
      s => s.kind === 'state' && Object.keys(s.state.entityPatches).length > 0
    );
    expect(hasPatches).toBe(true);

    replay.snapshots.forEach((_, index) => {
      const expected = game.snapshotSystem.getOmniscientSnapshotAt(index);
      const rebuilt = getReplayStateAt(replay, index);
      assert(expected.kind === 'state' && rebuilt.kind === 'state');

      expect(rebuilt.id).toBe(expected.id);
      expect(rebuilt.state).toEqual(expected.state);
      expect(rebuilt.hash).toBe(expected.hash);
    });
  }, 20000);
});

describe('isReplayCompatible', () => {
  const [major, minor, patch] = ENGINE_VERSION.split('.').map(Number);

  it.each([
    `${major}.${minor}.${patch}`,
    `${major}.${minor + 1}.0`,
    `${major}.0.${patch + 1}`
  ])('plays back a replay recorded by %s', version => {
    expect(isReplayCompatible(version)).toBe(true);
  });

  it.each([`${major + 1}.0.0`, `${major - 1}.9.9`, 'not-a-version', ''])(
    'refuses a replay recorded by %s',
    version => {
      expect(isReplayCompatible(version)).toBe(false);
    }
  );
});
