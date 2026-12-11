import { describe, expect, it, vi } from 'vitest';
import { GameClient } from '../../src/client/client';
import { ReplayPlayer } from '../../src/client/replay-player';
import { createGameReplay } from '../../src/game/replay';
import { GAME_PHASES } from '../../src/game/game.enums';
import {
  playReplayGame,
  REPLAY_PLAYER_IDS,
  setupReplayGame
} from '../helpers/replay-game';

// no delay between snapshots by default, so the tests don't wait for nothing
const setup = async ({ stepDelayMs = 0 }: { stepDelayMs?: number } = {}) => {
  const game = await setupReplayGame();
  await playReplayGame(game);
  const replay = createGameReplay(game);

  const player = new ReplayPlayer(replay, { stepDelayMs });
  const resync = vi.spyOn(player.networkAdapter, 'resync');
  const client = new GameClient({
    networkAdapter: player.networkAdapter,
    fxAdapter: { onDeclarePlayCard: () => {}, onCancelPlayCard: () => {} },
    gameType: 'online',
    playerId: REPLAY_PLAYER_IDS.player1,
    isSpectator: true
  });
  await player.initialize(client);

  const lastSnapshot = game.snapshotSystem.getLatestOmniscientSnapshot();
  const waitForEnd = () =>
    vi.waitFor(() => expect(player.isAtEnd && !player.isPlaying).toBe(true), {
      timeout: 5000
    });

  return { game, replay, player, client, resync, lastSnapshot, waitForEnd };
};

describe('ReplayPlayer', () => {
  it('shows the first snapshot, paused', async () => {
    const { player, client } = await setup();

    expect(player.cursor).toBe(0);
    expect(player.isPlaying).toBe(false);
    expect(client.isReady).toBe(true);
    expect(client.nextSnapshotId).toBe(1);
  });

  it('plays every snapshot to the end, rebuilding the same state as the game', async () => {
    const { player, client, resync, lastSnapshot, waitForEnd } = await setup();

    player.play();
    await waitForEnd();

    expect(lastSnapshot.kind === 'state' && lastSnapshot.hash).toBe(
      client.stateManager.hash
    );
    expect(client.state.phase.state).toBe(GAME_PHASES.GAME_END);
    expect(resync).not.toHaveBeenCalled();
  });

  it('sends the next snapshot only once the client processed the previous one', async () => {
    const { player, client, waitForEnd } = await setup();
    const sent: number[] = [];
    const processed: number[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    client.onUpdateCompleted(snapshot => {
      processed.push(snapshot.id);
      inFlight--;
    });
    player.onChange(() => {
      if (!sent.includes(player.cursor) && player.cursor > 0) {
        sent.push(player.cursor);
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
      }
    });

    player.play();
    await waitForEnd();

    expect(maxInFlight).toBe(1);
    expect(processed).toEqual(sent);
  });

  it('waits before sending each snapshot while playing', async () => {
    const { player } = await setup({ stepDelayMs: 200 });

    player.play();
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(player.cursor).toBe(0);

    await vi.waitFor(() => expect(player.cursor).toBe(1));
  });

  it('sends nothing more when paused during the delay', async () => {
    const { player } = await setup({ stepDelayMs: 200 });

    player.play();
    await new Promise(resolve => setTimeout(resolve, 100));
    player.pause();
    await new Promise(resolve => setTimeout(resolve, 250));

    expect(player.cursor).toBe(0);
  });

  it('steps forward without waiting', async () => {
    const { player } = await setup({ stepDelayMs: 10_000 });

    await player.stepForward();

    expect(player.cursor).toBe(1);
  });

  it('steps forward one snapshot at a time while paused', async () => {
    const { player, client } = await setup();

    await player.stepForward();
    expect(player.cursor).toBe(1);
    expect(client.nextSnapshotId).toBe(2);

    await player.stepForward();
    expect(player.cursor).toBe(2);
    expect(client.nextSnapshotId).toBe(3);
  });

  it('finishes the snapshot being sent when paused, then stops', async () => {
    const { player, client } = await setup();
    // the cursor moves right before the snapshot is sent to the client
    player.onChange(() => {
      if (player.cursor === 1) player.pause();
    });

    player.play();
    await vi.waitFor(() => expect(client.nextSnapshotId).toBe(2));
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(player.cursor).toBe(1);
    expect(player.isPlaying).toBe(false);
  });

  it('rewinds the client back to the first snapshot', async () => {
    const { player, client, replay } = await setup();
    await player.stepForward();
    await player.stepForward();

    await player.rewind();

    expect(player.cursor).toBe(0);
    expect(client.nextSnapshotId).toBe(1);
    const first = replay.snapshots[0];
    expect(first.kind === 'state' && first.hash).toBe(client.stateManager.hash);
  });

  it('plays from the start again after rewinding at the end', async () => {
    const { player, client, lastSnapshot, waitForEnd } = await setup();
    player.play();
    await waitForEnd();

    await player.rewind();
    player.play();
    await waitForEnd();

    expect(lastSnapshot.kind === 'state' && lastSnapshot.hash).toBe(
      client.stateManager.hash
    );
  });

  it('resyncs the client from the state rebuilt at the current snapshot', async () => {
    const { player, replay } = await setup();
    await player.stepForward();
    await player.stepForward();

    const { snapshot } = await player.networkAdapter.resync();

    expect(snapshot.id).toBe(replay.snapshots[2].id);
  });
});

describe('a spectating client', () => {
  it('can never act, even watching the side of the active player', async () => {
    const { client, player } = await setup();
    while (
      !client.getActivePlayerIds().includes(REPLAY_PLAYER_IDS.player1) &&
      !player.isAtEnd
    ) {
      await player.stepForward();
    }

    expect(client.getActivePlayerIds()).toContain(REPLAY_PLAYER_IDS.player1);
    expect(client.isActive()).toBe(false);
    expect(client.ui.globalActions).toEqual([]);
  });

  it('sends no input', async () => {
    const { client, player } = await setup();
    const dispatch = vi.spyOn(player.networkAdapter, 'dispatch');

    client.dispatch({ type: 'pass', payload: { playerId: REPLAY_PLAYER_IDS.player1 } });

    expect(dispatch).not.toHaveBeenCalled();
  });
});
