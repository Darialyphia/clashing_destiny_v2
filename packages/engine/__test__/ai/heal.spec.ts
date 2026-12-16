import { afterEach, describe, expect, it, vi } from 'vitest';
import { AISystem } from '../../src/ai/ai.system';
import { stats } from '../../src/ai/ai-score';
import { evaluateHeal, evaluateMinionThreatOnBoard } from '../../src/ai/evaluation';
import { pickHealTarget } from '../../src/ai/pick-hints';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const HEAL = 2;

// 1 atk, 4 hp
const sturdy = makeTestMinion({ id: 'test-sturdy', manaSupply: 2, maxHp: 4 });
// 2 atk, 4 hp
const brute: MinionBlueprint = {
  ...makeTestMinion({ id: 'test-brute', manaSupply: 2, maxHp: 4 }),
  atk: 2
};

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AI healing', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(sturdy, brute)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(sturdy.id, 10))
      .withPlayer2Deck(deckOf(sturdy.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const addMinion = (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: 'base' | typeof LEFT = 'base',
    index = 0
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  const damage = (minion: MinionCard, amount: number) =>
    minion.takeDamage(minion, new AbilityDamage(amount));

  describe('evaluateHeal', () => {
    it('is worthless on an undamaged minion', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, sturdy.id);

      expect(evaluateHeal(session.game, session.player1, ally, HEAL)).toBe(0);
    });

    it('is worth the hp actually restored', async () => {
      const session = await start();
      const badlyHurt = await addMinion(session, p1, sturdy.id, 'base', 0);
      const scratched = await addMinion(session, p1, sturdy.id, 'base', 1);
      await damage(badlyHurt, 3);
      await damage(scratched, 1);

      expect(evaluateHeal(session.game, session.player1, badlyHurt, HEAL)).toBe(stats(2));
      expect(evaluateHeal(session.game, session.player1, scratched, HEAL)).toBe(stats(1));
    });

    it('is negative on an enemy minion', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, sturdy.id);
      await damage(enemy, 3);

      expect(evaluateHeal(session.game, session.player1, enemy, HEAL)).toBe(-stats(2));
    });

    it('is worth the minion threat on top when it takes it out of lethal range', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, sturdy.id, LEFT);
      await addMinion(session, p2, brute.id, LEFT);
      // 1 hp left: the brute kills it, 3 hp after the heal: it does not
      await damage(ally, 3);

      expect(evaluateHeal(session.game, session.player1, ally, HEAL)).toBe(
        stats(2) + evaluateMinionThreatOnBoard(session.game, ally)
      );
    });
  });

  describe('pickHealTarget', () => {
    it('prefers the ally whose heal is worth the most', async () => {
      const session = await start();
      const badlyHurt = await addMinion(session, p1, sturdy.id, 'base', 0);
      const scratched = await addMinion(session, p1, sturdy.id, 'base', 1);
      await damage(badlyHurt, 3);
      await damage(scratched, 1);
      const pick = pickHealTarget(HEAL);

      expect(pick(badlyHurt, session.game, session.player1, null as any)).toBeGreaterThan(
        pick(scratched, session.game, session.player1, null as any)
      );
    });
  });

  describe('Healing Mystic played by the AI', () => {
    /**
     * plays Healing Mystic by hand, then hands its On Enter heal selection to the AI
     */
    const playMysticWithAiHeal = async (session: TestSession) => {
      const mystic = await session.addCardToHand<MinionCard>(p1, 'healing-mystic');
      const playing = session.declarePlay(p1, mystic.id);
      await vi.waitFor(() =>
        expect(session.game.interaction.getState()).toBe(
          INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', 5).id }
      });
      await vi.waitFor(() =>
        expect(session.game.interaction.getState()).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );

      const ai = new AISystem(session.game, p1, () => {});
      await ai.playBestMove();
      await playing;

      return mystic;
    };

    it('heals the most damaged ally', async () => {
      const session = await start();
      const badlyHurt = await addMinion(session, p1, sturdy.id, 'base', 0);
      const scratched = await addMinion(session, p1, sturdy.id, 'base', 1);
      await damage(badlyHurt, 3);
      await damage(scratched, 1);

      await playMysticWithAiHeal(session);

      expect(badlyHurt.remainingHp).toBe(3);
      expect(scratched.remainingHp).toBe(3);
    });

    it('cancels the heal rather than healing an enemy', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, sturdy.id);
      await damage(enemy, 3);

      const mystic = await playMysticWithAiHeal(session);

      expect(enemy.remainingHp).toBe(1);
      expect(mystic.location).toBe(CARD_LOCATIONS.BASE);
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    });
  });
});
