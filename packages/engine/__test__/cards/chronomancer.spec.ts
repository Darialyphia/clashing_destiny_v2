import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { connectClient } from '../helpers/test-client';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Chronomancer', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const playMinion = async (session: TestSession, blueprintId: string, index: number) => {
    const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
    await session.game.snapshotSystem.takeSnapshot();
    const playing = session.declarePlay(p1, card.id);
    await vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', index).id }
    });
    await playing;
    return card;
  };

  it('reserves a copy of the card played before it, leaving the original on the board', async () => {
    const session = await start();
    const { resync, waitToCatchUp } = await connectClient(session, p1);

    const previous = await playMinion(session, filler.id, 0);
    await session.pass(p2);
    const chronomancer = await playMinion(session, 'chronomancer', 1);
    await waitToCatchUp();

    expect(chronomancer.location).toBe(CARD_LOCATIONS.BASE);
    expect(previous.location).toBe(CARD_LOCATIONS.BASE);
    const reserve = session.getCardsInReserve(p1);
    expect(reserve).toHaveLength(1);
    expect(reserve[0]).not.toBe(previous);
    expect(reserve[0].blueprintId).toBe(filler.id);
    expect(resync).not.toHaveBeenCalled();
  });

  it('reserves nothing when it is the first card played this turn', async () => {
    const session = await start();
    const locations = session.game.cardSystem.cards
      .filter(card => card.blueprintId === 'test-location')
      .map(card => [card, card.location] as const);

    const chronomancer = await playMinion(session, 'chronomancer', 0);

    expect(chronomancer.location).toBe(CARD_LOCATIONS.BASE);
    expect(session.getCardsInReserve(p1)).toHaveLength(0);
    for (const [card, location] of locations) expect(card.location).toBe(location);
  });
});
