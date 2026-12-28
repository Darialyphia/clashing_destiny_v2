import { afterEach, describe, expect, it } from 'vitest';
import { GAME_PHASES } from '../../src/game/game.enums';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';
import { deckOf, makeTestMinion } from '../helpers/test-cards';

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

// deck filler with a fixed cost, so balance changes to real cards don't affect the expected costs
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, manaCost: 3 });

describe('Resource-related cards', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('Flutter Crane draws a card when it moves', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    const crane = await session.addMinionToBoard(p1, 'flutter-crane', 'base', 0);
    const handSize = session.getCardsInHand(p1).length;

    await session.move(p1, crane.id, 'base', 1);

    expect(session.getCardsInHand(p1)).toHaveLength(handSize + 1);
    expect(session.getCardsInReserve(p1)).toHaveLength(0);
  });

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

  it('Soul Arbiter makes cards in the opponent hand cost 1 more each turn it channels, and the increase outlives it', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    const p2 = TEST_PLAYER_IDS.player2;
    const arbiter = await session.addMinionToBoard(p1, 'soul-arbiter', 'base', 0);
    // leave room in the opponent hand so they draw a card after the first Channel
    await session.getCardsInHand(p2)[0].removeFromCurrentLocation();
    const heldCards = session.getCardsInHand(p2);

    await playToNextTurn(session);

    const drawnCard = session.getCardsInHand(p2).find(card => !heldCards.includes(card))!;
    expect(heldCards.map(card => card.manaCost)).toEqual([4, 4, 4, 4]);
    expect(drawnCard.manaCost).toBe(3);

    await playToNextTurn(session);

    expect(heldCards.map(card => card.manaCost)).toEqual([5, 5, 5, 5]);
    expect(drawnCard.manaCost).toBe(4);

    await arbiter.destroy(arbiter);

    expect(heldCards.map(card => card.manaCost)).toEqual([5, 5, 5, 5]);
  });
});
