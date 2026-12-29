import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const ZEAL = 3;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 10 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('War Judicator', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    const judicator = await session.addMinionToBoard(p1, 'war-judicator', LEFT, 0);
    return {
      session,
      judicator,
      left: session.player1.boardSide.leftBattlefield,
      // spied on: the reserved cards are already in hand once the next turn has started
      reserve: vi.spyOn(session.player1.cardManager, 'drawIntoReserve')
    };
  };

  const startNextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    while (session.game.turnSystem.elapsedTurns === turn) {
      await session.pass(session.game.turnSystem.initiativePlayer.id as TestPlayerId);
    }
  };

  it('reserves a card at the end of each turn with Zeal, not when gaining it', async () => {
    const { session, left, reserve } = await start();

    for (let turn = 1; turn <= 2; turn++) {
      await left.gainScore(ZEAL);
      expect(reserve).toHaveBeenCalledTimes(turn - 1);

      await startNextTurn(session);
      expect(reserve).toHaveBeenCalledTimes(turn);
    }
  });

  it('does not reserve a card at the end of a turn without Zeal', async () => {
    const { session, left, reserve } = await start();

    await left.gainScore(ZEAL - 1);
    await startNextTurn(session);
    expect(reserve).not.toHaveBeenCalled();
  });

  it('does not reserve a card when it left the battlefield before the end of the turn', async () => {
    const { session, judicator, left, reserve } = await start();

    await left.gainScore(ZEAL);
    await judicator.sendToDiscardPile();
    await startNextTurn(session);
    expect(reserve).not.toHaveBeenCalled();
  });
});
