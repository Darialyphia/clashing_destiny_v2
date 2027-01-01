import { afterEach, describe, expect, it } from 'vitest';
import {
  evaluateManaGained,
  evaluateMinionRecalled,
  evaluateMinionStatsInHand,
  evaluateMinionThreatOnBoard
} from '../../src/ai/evaluation';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AI: recall', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('a recalled minion is worth its stats back in hand, less the mana to play it again and its threat on board', async () => {
    const session = await start();
    const minion = (await session.addMinionToBoard(
      p1,
      'songweaver',
      'base',
      0
    )) as MinionCard;

    expect(evaluateMinionRecalled(session.game, session.player1, minion)).toBe(
      evaluateMinionStatsInHand(minion) -
        evaluateManaGained(session.player1, session.player1, minion.manaCost) -
        evaluateMinionThreatOnBoard(session.game, minion)
    );
  });

  describe('Songweaver', () => {
    const playValue = (session: TestSession, songweaver: MinionCard) =>
      songweaver.blueprint.aiHints.shouldPlay(session.game, songweaver);

    it('is not worth more for recalling another Songweaver it could play again', async () => {
      const session = await start();
      const inHand = await session.addCardToHand<MinionCard>(p1, 'songweaver');
      const valueAlone = playValue(session, inHand);

      // ready in base, as a Songweaver just played: bouncing it back and forth is a loop
      await session.addMinionToBoard(p1, 'songweaver', 'base', 0);

      expect(playValue(session, inHand)).toBe(valueAlone);
    });

    it('is worth more for recalling a cheap exhausted ally, to draw a card', async () => {
      const session = await start();
      const inHand = await session.addCardToHand<MinionCard>(p1, 'songweaver');
      const valueAlone = playValue(session, inHand);

      const ally = (await session.addMinionToBoard(
        p1,
        filler.id,
        'base',
        0
      )) as MinionCard;
      await ally.exhaust();

      expect(playValue(session, inHand)).toBeGreaterThan(valueAlone);
    });
  });
});
