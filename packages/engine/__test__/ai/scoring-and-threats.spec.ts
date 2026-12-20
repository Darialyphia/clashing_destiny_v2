import { afterEach, describe, expect, it } from 'vitest';
import { AI_SCORE, stats } from '../../src/ai/ai-score';
import {
  evaluateDestroy,
  evaluateExhaustionExposure,
  evaluateMinionScoringReward,
  evaluateMinionThreatOnBoard,
  predictCombat
} from '../../src/ai/evaluation';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const minion = (
  id: string,
  { atk, maxHp, commandment }: { atk: number; maxHp: number; commandment: number }
): MinionBlueprint => ({
  ...makeTestMinion({ id, manaSupply: 2, maxHp }),
  atk,
  commandment,
  aiHints: defaultAIMinion
});

// 2 influence, and kills the raider when it retaliates
const scorer = minion('test-scorer', { atk: 2, maxHp: 3, commandment: 2 });
// kills the scorer, but dies to its retaliation
const raider = minion('test-raider', { atk: 3, maxHp: 2, commandment: 0 });
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AI: scoring and threats', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(scorer, raider, filler)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    // no hidden card to fear: the opponent cannot add influence from their hand
    for (const card of [...session.player2.cardManager.hand]) {
      session.player2.cardManager.discard(card);
    }
    return session;
  };

  const add = (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: 'base' | typeof LEFT,
    index: number
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  describe('scoring', () => {
    it('is worth less than passing on a battlefield already won', async () => {
      const session = await start();
      const minion = await add(session, p1, scorer.id, LEFT, 0);
      session.player1.boardSide.leftBattlefield.setScore(5);

      expect(evaluateMinionScoringReward(session.game, minion)).toBeLessThan(
        AI_SCORE.PASS
      );
    });

    it('is still worth it when it wins the battlefield', async () => {
      const session = await start();
      const minion = await add(session, p1, scorer.id, LEFT, 0);

      expect(evaluateMinionScoringReward(session.game, minion)).toBeGreaterThan(
        AI_SCORE.PASS
      );
    });

    it('risks the minion when an enemy there could only destroy it once it is exhausted', async () => {
      const session = await start();
      const minion = await add(session, p1, scorer.id, LEFT, 0);
      const enemy = await add(session, p2, raider.id, LEFT, 0);

      expect(predictCombat(enemy, minion).attackerDies).toBe(true);
      expect(predictCombat(enemy, minion, { assumeTargetExhausted: true })).toMatchObject(
        { targetDies: true, attackerDies: false }
      );
      expect(evaluateExhaustionExposure(session.game, minion)).toBe(
        -evaluateDestroy(session.game, session.player1, minion) * 0.75
      );

      // an exhausted enemy cannot attack this turn
      await enemy.exhaust();
      expect(evaluateExhaustionExposure(session.game, minion)).toBe(0);
    });
  });

  describe('threats', () => {
    it('Backstab: more damage, and more threat, against an exhausted minion', async () => {
      const session = await start();
      const kaido = await add(session, p2, 'kaido-assassin', LEFT, 0);
      // 2 atk and 3 hp: Backstab 1 makes the difference
      const target = await add(session, p1, scorer.id, LEFT, 0);

      expect(predictCombat(kaido, target).targetDies).toBe(false);
      expect(
        predictCombat(kaido, target, { assumeTargetExhausted: true }).targetDies
      ).toBe(true);
      expect(evaluateMinionThreatOnBoard(session.game, kaido)).toBe(
        stats(kaido.atk + kaido.commandment + kaido.remainingHp) + stats(1) * 0.5
      );
    });

    it('Shadow Watcher: threatens to grow while it has allies', async () => {
      const session = await start();
      const watcher = await add(session, p2, 'shadow-watcher', LEFT, 0);
      const alone = evaluateMinionThreatOnBoard(session.game, watcher);

      await add(session, p2, filler.id, LEFT, 1);

      expect(evaluateMinionThreatOnBoard(session.game, watcher)).toBeGreaterThan(alone);
    });

    it('Solarius: threatens to buff its allies on its battlefield', async () => {
      const session = await start();
      const solarius = await add(session, p2, 'solarius', LEFT, 0);
      const alone = evaluateMinionThreatOnBoard(session.game, solarius);

      await add(session, p2, filler.id, LEFT, 1);

      expect(evaluateMinionThreatOnBoard(session.game, solarius)).toBeGreaterThan(alone);
    });
  });
});
