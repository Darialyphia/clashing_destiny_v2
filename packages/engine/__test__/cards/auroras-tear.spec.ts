import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe("Aurora's Tear", () => {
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

  it('is not playable without an ally minion', async () => {
    const session = await start();
    await session.addMinionToBoard(p2, filler.id, LEFT, 0);
    const spell = await session.addCardToHand<SpellCard>(p1, 'aurorasTear');

    expect(spell.canPlay()).toBe(false);
  });

  it('puts an ally minion into the Reserve, and it joins the hand next turn', async () => {
    const session = await start();
    const minion = await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    const spell = await session.addCardToHand<SpellCard>(p1, 'aurorasTear');
    const space = session.getBoardSpace(p1, LEFT, 1);

    const playing = session.declarePlay(p1, spell.id);
    await vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );
    // a single target commits as soon as it is selected
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: minion.id }
    });
    await playing;

    expect(minion.location).toBe(CARD_LOCATIONS.RESERVE);
    expect(space.isEmpty).toBe(true);
    expect(session.getCardsInReserve(p1)).toEqual([minion]);

    await playToNextTurn(session);

    expect(minion.location).toBe(CARD_LOCATIONS.HAND);
    expect(session.getCardsInHand(p1)).toContain(minion);
    expect(session.getCardsInReserve(p1)).toHaveLength(0);
  });
});
