import { assert, describe, expect, it } from 'vitest';
import { Game } from '../../src/game/game';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import { CARD_KINDS } from '../../src/card/card.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { GAME_PHASES } from '../../src/game/game.enums';
import { createGameReplay, type GameReplay } from '../../src/game/replay';
import { ENGINE_VERSION } from '../../src/engine-version';

const buildDeck = () => {
  const blueprints = Object.values(CARDS_DICTIONARY);
  const locations = blueprints.filter(b => b.kind === CARD_KINDS.LOCATION).slice(0, 3);
  const others = blueprints.filter(b => b.collectable && b.kind !== CARD_KINDS.LOCATION);

  return [
    ...Array.from({ length: 40 }, (_, i) => others[i % others.length]),
    ...locations
  ].map(blueprint => ({ blueprintId: blueprint.id, isFoil: false }));
};

const setup = async () => {
  const game = new Game({
    id: 'replay-test',
    rngSeed: 'replay-seed',
    overrides: { cardPool: CARDS_DICTIONARY },
    players: [
      { id: 'p1', name: 'Player 1', deck: { cards: buildDeck() } },
      { id: 'p2', name: 'Player 2', deck: { cards: buildDeck() } }
    ],
    history: [],
    enableSnapshots: true
  });
  await game.initialize();
  return game;
};

describe('createGameReplay', () => {
  it('records the engine version that recorded it', async () => {
    const game = await setup();

    expect(createGameReplay(game).engineVersion).toBe(ENGINE_VERSION);
  });

  it('records the game options without the history', async () => {
    const game = await setup();

    const replay = createGameReplay(game);

    expect(replay.gameId).toBe('replay-test');
    expect(replay.initialState.rngSeed).toBe('replay-seed');
    expect(replay.initialState).not.toHaveProperty('history');
  });

  it('holds every snapshot in order, the first one adding every entity', async () => {
    const game = await setup();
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
    const game = await setup();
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
