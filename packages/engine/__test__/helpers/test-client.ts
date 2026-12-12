import { expect, vi } from 'vitest';
import { GameClient, type NetworkAdapter } from '../../src/client/client';
import type { TestPlayerId, TestSession } from './test-session';

/** A client following the session's game from the point of view of a player, as it would over the network. */
export const connectClient = async (session: TestSession, playerId: TestPlayerId) => {
  const { game } = session;
  const getLatestSnapshot = () => game.snapshotSystem.getLatestSnapshotForPlayer(playerId);

  const resync = vi.fn<NetworkAdapter['resync']>(async () => ({
    snapshot: getLatestSnapshot(),
    history: game.inputSystem.serialize()
  }));

  const client = new GameClient({
    networkAdapter: {
      dispatch: input => game.dispatch(input),
      subscribe: cb => {
        game.subscribeForPlayer(playerId, cb);
      },
      resync
    },
    fxAdapter: { onDeclarePlayCard: () => {}, onCancelPlayCard: () => {} },
    gameType: 'local',
    playerId,
    isSpectator: false
  });
  await client.initialize(getLatestSnapshot());

  const waitToCatchUp = () =>
    vi.waitFor(() => {
      expect(client.nextSnapshotId - 1).toBe(getLatestSnapshot().id);
      expect(client.isPlayingFx).toBe(false);
    });

  return { client, resync, waitToCatchUp };
};
