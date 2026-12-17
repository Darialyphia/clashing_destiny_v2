import { afterEach, describe, expect, it } from 'vitest';
import { evaluateDestroy, evaluateMinionThreatOnBoard } from '../../src/ai/evaluation';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Cursed Dervish', () => {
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

  it.each([
    ['a battlefield', LEFT],
    ['the base', 'base']
  ] as const)('summons a Wind Dervish where it died, in %s', async (_label, zone) => {
    const session = await start();
    const dervish = await session.addMinionToBoard(p1, 'cursed-dervish', zone, 1);

    await dervish.destroy(dervish);

    const summoned = session.getBoardSpace(p1, zone, 1).card;
    expect(summoned?.blueprintId).toBe('wind-dervish');
    expect(summoned?.player.id).toBe(p1);
  });

  it('is worth less to destroy for the opponent, as it leaves a Wind Dervish behind', async () => {
    const session = await start();
    const dervish = await session.addMinionToBoard(p1, 'cursed-dervish', LEFT, 0);

    expect(evaluateDestroy(session.game, session.player2, dervish)).toBeLessThan(
      evaluateMinionThreatOnBoard(session.game, dervish)
    );
  });
});
