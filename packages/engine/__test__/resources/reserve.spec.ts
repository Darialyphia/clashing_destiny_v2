import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { GAME_PHASES } from '../../src/game/game.enums';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';
import { deckOf, makeTestMinion } from '../helpers/test-cards';

const supply3 = makeTestMinion({ id: 'test-supply-3', manaSupply: 3 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Reserve', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(supply3)
      .withPlayer1Deck(deckOf(supply3.id, 20))
      .withPlayer2Deck(deckOf(supply3.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const playToNextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as any);
    await session.pass(first.opponent.id as any);
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );
  };

  it('adds reserved cards to the hand at the next turn, after the draw, and counts them for mana', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    const reserved = await session.addCardToReserve(p1, supply3.id);

    expect(reserved.location).toBe(CARD_LOCATIONS.RESERVE);
    expect(session.getCardsInHand(p1)).toHaveLength(5);

    await playToNextTurn(session);

    expect(session.getCardsInHand(p1)).toHaveLength(6);
    expect(session.getCardsInHand(p1)).toContain(reserved);
    expect(session.player1.mana).toBe(18);
  });

  it('banishes reserved cards that would take the hand above 10', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    for (let i = 0; i < 4; i++) await session.addCardToHand(p1, supply3.id);
    const reserved = [];
    for (let i = 0; i < 3; i++) reserved.push(await session.addCardToReserve(p1, supply3.id));

    await playToNextTurn(session);

    expect(session.getCardsInHand(p1)).toHaveLength(10);
    expect(reserved.map(card => card.location)).toEqual([
      CARD_LOCATIONS.HAND,
      CARD_LOCATIONS.BANISH_PILE,
      CARD_LOCATIONS.BANISH_PILE
    ]);
  });

  it('can draw cards straight into the Reserve, without going through the hand', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    const deckSize = session.player1.cardManager.remainingCardsInMainDeck;

    const reserved = await session.player1.cardManager.drawIntoReserve(2);

    expect(reserved.map(card => card.location)).toEqual([
      CARD_LOCATIONS.RESERVE,
      CARD_LOCATIONS.RESERVE
    ]);
    expect(session.getCardsInHand(p1)).toHaveLength(5);
    expect(session.player1.cardManager.remainingCardsInMainDeck).toBe(deckSize - 2);

    await playToNextTurn(session);

    expect(session.getCardsInHand(p1)).toHaveLength(7);
  });

  it('shows the opponent how many cards are in the Reserve, but not which', async () => {
    const session = await start();
    const reserved = await session.player1.cardManager.drawIntoReserve(2);
    await session.game.snapshotSystem.takeSnapshot();

    const opponentView = session.game.snapshotSystem.getLatestSnapshotForPlayer(
      TEST_PLAYER_IDS.player2
    );
    if (opponentView.kind !== 'state') throw new Error('expected a state snapshot');

    expect(opponentView.state.entities[session.player1.id]).toMatchObject({
      reserveSize: 2
    });
    for (const card of reserved) {
      expect(opponentView.state.entities[card.id]).toBeUndefined();
    }
  });
});
