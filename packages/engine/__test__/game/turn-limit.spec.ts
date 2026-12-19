import { afterEach, describe, expect, it } from 'vitest';
import { GAME_OVER_REASONS, GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });

describe('turn limit', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const endTurn = async (session: TestSession) => {
    const first = session.game.turnSystem.initiativePlayer;
    for (const player of [first, first.opponent]) {
      await session.game.dispatch({ type: 'pass', payload: { playerId: player.id } });
    }
  };

  it('ends the game at the end of turn MAX_TURNS, for the player with the most VP', async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ MAX_TURNS: 2 })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(
      snapshot =>
        snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN
    );
    session.player2.setVictoryPoints(1);

    await endTurn(session);
    expect(session.phase).toBe(GAME_PHASES.MAIN);

    await endTurn(session);
    expect(session.phase).toBe(GAME_PHASES.GAME_END);
    expect(session.game.gamePhaseSystem.result?.reason).toBe(
      GAME_OVER_REASONS.TURN_LIMIT
    );
    expect(session.game.gamePhaseSystem.winners.map(w => w.id)).toEqual([
      TEST_PLAYER_IDS.player2
    ]);
  });
});
