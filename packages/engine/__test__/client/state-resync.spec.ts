import { describe, expect, it, vi } from 'vitest';
import { Game } from '../../src/game/game';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import { CARD_KINDS } from '../../src/card/card.enums';
import { GameClient, type NetworkAdapter } from '../../src/client/client';
import type { PlayerViewModel } from '../../src/client/view-models/player.model';

const PLAYER_ID = 'p1';
const OPPONENT_ID = 'p2';

const buildDeck = () => {
  const blueprints = Object.values(CARDS_DICTIONARY);
  const locations = blueprints.filter(b => b.kind === CARD_KINDS.LOCATION).slice(0, 3);
  const others = blueprints.filter(b => b.collectable && b.kind !== CARD_KINDS.LOCATION);

  return [
    ...Array.from({ length: 40 }, (_, i) => others[i % others.length]),
    ...locations
  ].map(blueprint => ({ blueprintId: blueprint.id, isFoil: false }));
};

/** Online, the game doesn't wait for its clients to play a snapshot before it goes on. */
const setup = async ({ isOnline = false } = {}) => {
  const game = new Game({
    id: 'resync-test',
    rngSeed: 'resync-seed',
    overrides: { cardPool: CARDS_DICTIONARY },
    players: [
      { id: PLAYER_ID, name: 'Player 1', deck: { cards: buildDeck() } },
      { id: OPPONENT_ID, name: 'Player 2', deck: { cards: buildDeck() } }
    ],
    enableSnapshots: true
  });
  await game.initialize();

  const getFullState = () => ({
    snapshot: game.snapshotSystem.getLatestSnapshotForPlayer(PLAYER_ID),
    history: game.inputSystem.serialize()
  });

  const networkAdapter: NetworkAdapter = {
    dispatch: input => game.dispatch(input),
    subscribe: cb => {
      game.subscribeForPlayer(PLAYER_ID, async snapshot => {
        const isPlayed = cb(snapshot);
        if (!isOnline) await isPlayed;
      });
    },
    resync: vi.fn(async () => getFullState())
  };

  const client = new GameClient({
    networkAdapter,
    fxAdapter: { onDeclarePlayCard: () => {}, onCancelPlayCard: () => {} },
    gameType: 'local',
    playerId: PLAYER_ID,
    isSpectator: false
  });
  const initialSnapshot = getFullState().snapshot;
  await client.initialize(initialSnapshot);

  const waitForClientToCatchUp = () =>
    vi.waitFor(() => {
      const latest = game.snapshotSystem.getLatestSnapshotForPlayer(PLAYER_ID);
      expect(client.nextSnapshotId - 1).toBe(latest.id);
    });

  const mulligan = async () => {
    await game.dispatch({
      type: 'chooseCards',
      payload: { playerId: PLAYER_ID, indices: [0, 1] }
    });
    await game.dispatch({
      type: 'chooseCards',
      payload: { playerId: OPPONENT_ID, indices: [2] }
    });
    await waitForClientToCatchUp();
  };

  return {
    game,
    client,
    networkAdapter,
    mulligan,
    initialSnapshotId: initialSnapshot.id
  };
};

describe('client state resync', () => {
  it('rebuilds the same state as the server from patches, without resyncing', async () => {
    const { game, client, networkAdapter, mulligan, initialSnapshotId } = await setup();

    await mulligan();

    expect(client.nextSnapshotId - 1).toBeGreaterThan(initialSnapshotId);
    expect(networkAdapter.resync).not.toHaveBeenCalled();
    const latest = game.snapshotSystem.getLatestSnapshotForPlayer(PLAYER_ID);
    expect(latest.kind === 'state' && latest.hash).toBe(client.stateManager.hash);
  });

  it('resyncs from the full state when the client state drifts from the server', async () => {
    const { game, client, networkAdapter, mulligan } = await setup();
    const opponent = client.state.entities[OPPONENT_ID] as PlayerViewModel;
    client.state.entities[OPPONENT_ID] = opponent.update({ name: 'drifted' });

    await mulligan();

    expect(networkAdapter.resync).toHaveBeenCalledOnce();
    const latest = game.snapshotSystem.getLatestSnapshotForPlayer(PLAYER_ID);
    expect(latest.kind === 'state' && latest.hash).toBe(client.stateManager.hash);
    expect((client.state.entities[OPPONENT_ID] as PlayerViewModel).name).toBe('Player 2');
  });

  it('drops the snapshot that is still playing when it is initialized again', async () => {
    const { game, client, networkAdapter, mulligan } = await setup({ isOnline: true });
    let finishFx!: () => void;
    vi.spyOn(client.fx, 'emit').mockReturnValueOnce(
      new Promise(resolve => {
        finishFx = resolve;
      })
    );

    const isMulliganDone = mulligan();
    await vi.waitFor(() => expect(game.inputSystem.serialize()).toHaveLength(2));
    // as a reconnection does
    await client.initialize(game.snapshotSystem.getLatestSnapshotForPlayer(PLAYER_ID));
    finishFx();
    await isMulliganDone;
    await vi.waitFor(() => expect(client.isPlayingFx).toBe(false));

    expect(networkAdapter.resync).not.toHaveBeenCalled();
    const latest = game.snapshotSystem.getLatestSnapshotForPlayer(PLAYER_ID);
    expect(latest.kind === 'state' && latest.hash).toBe(client.stateManager.hash);
  });
});
