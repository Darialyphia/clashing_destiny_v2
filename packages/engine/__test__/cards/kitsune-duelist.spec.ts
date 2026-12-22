import { afterEach, describe, expect, it } from 'vitest';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const makeEnemy = (id: string, atk: number, maxHp = 20) => ({
  ...makeTestMinion({ id, manaSupply: 1, maxHp }),
  atk
});

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });
const harmless = makeEnemy('test-harmless', 0);
const weak = makeEnemy('test-weak', 1);
const fighter = makeEnemy('test-fighter', 3);
// trades with the 3 hp Kitsune Duelist, unless it is weakened
const killer = makeEnemy('test-killer', 4, 3);
const sturdy = makeEnemy('test-sturdy', 2);
const frail = makeEnemy('test-frail', 2, 3);
// wins the battlefield alone: attacking instead of scoring costs its allies nothing
const holder = {
  ...makeTestMinion({ id: 'test-holder', manaSupply: 1 }),
  commandment: 10
};

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Kitsune Duelist', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const setup = async (enemyId: string) => {
    const session = await TestSession.builder()
      .withBlueprints(filler, harmless, weak, fighter, killer, sturdy, frail, holder)
      .withConfig({ SHOULD_PAY_MANA: false, CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);

    const kitsune = await session.addMinionToBoard(p1, 'kitsune-duelist', LEFT, 0);
    const enemy = await session.addMinionToBoard(p2, enemyId, LEFT, 0);
    return { session, kitsune, enemy };
  };

  const attack = async (
    session: TestSession,
    attacker: MinionCard,
    target: MinionCard
  ) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (!current.equals(attacker.player)) await session.pass(current.id as TestPlayerId);
    await session.dispatch({
      type: 'declareAttack',
      payload: {
        playerId: attacker.player.id,
        attackerId: attacker.id,
        targetId: target.id
      }
    });
  };

  /** the attack of a minion right after each attack is declared: the effect has already happened */
  const trackAtkOnAttack = (session: TestSession, minion: MinionCard) => {
    const values: number[] = [];
    session.game.on(GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET, () => {
      values.push(minion.atk);
    });
    return values;
  };

  it('weakens its target while it retaliates, until the end of combat', async () => {
    const { session, kitsune, enemy } = await setup(fighter.id);
    const atkOnAttack = trackAtkOnAttack(session, enemy);

    await attack(session, kitsune, enemy);

    expect(atkOnAttack).toEqual([1]);
    expect(kitsune.remainingHp).toBe(kitsune.maxHp - 1);
    expect(enemy.remainingHp).toBe(enemy.maxHp - kitsune.atk);
    expect(enemy.atk).toBe(3);
    expect(enemy.modifiers.has('kitsune-duelist-debuff')).toBe(false);
  });

  it('does not reduce attack below 0', async () => {
    const { session, kitsune, enemy } = await setup(weak.id);
    const atkOnAttack = trackAtkOnAttack(session, enemy);

    await attack(session, kitsune, enemy);

    expect(atkOnAttack).toEqual([0]);
    expect(kitsune.remainingHp).toBe(kitsune.maxHp);
    expect(enemy.atk).toBe(1);
  });

  it('stops weakening its target when it is destroyed before the strikes', async () => {
    const { session, kitsune, enemy } = await setup(fighter.id);
    const atkOnAttack = trackAtkOnAttack(session, enemy);
    // like a secret would
    session.game.on(GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET, () =>
      kitsune.destroy(enemy)
    );

    await attack(session, kitsune, enemy);

    expect(kitsune.isAlive).toBe(false);
    expect(enemy.remainingHp).toBe(enemy.maxHp);
    expect(atkOnAttack).toEqual([1]);
    expect(enemy.atk).toBe(3);
  });

  it('only weakens the target of its own attacks', async () => {
    const { session, kitsune, enemy } = await setup(fighter.id);
    const ally = await session.addMinionToBoard(p1, harmless.id, LEFT, 1);
    const bystander = await session.addMinionToBoard(p2, fighter.id, LEFT, 1);
    const enemyAtk = trackAtkOnAttack(session, enemy);
    const bystanderAtk = trackAtkOnAttack(session, bystander);

    await attack(session, ally, enemy);
    await attack(session, kitsune, enemy);

    expect(enemyAtk).toEqual([3, 1]);
    expect(bystanderAtk).toEqual([3, 3]);
  });

  it('does not weaken a minion attacking it', async () => {
    const { session, kitsune, enemy } = await setup(fighter.id);

    await attack(session, enemy, kitsune);

    expect(enemy.atk).toBe(3);
    expect(kitsune.isAlive).toBe(false);
  });

  describe('AI', () => {
    /** what attacking is worth to the AI, with the effect and with the same minion without it */
    const getAttackScores = async (enemyId: string) => {
      const { session, kitsune, enemy } = await setup(enemyId);
      await session.addMinionToBoard(p1, holder.id, LEFT, 1);
      return {
        score: kitsune.blueprint.aiHints.shouldAttack(session.game, kitsune, enemy),
        vanilla: defaultAIMinion.shouldAttack(session.game, kitsune, enemy)
      };
    };

    it('attacks a minion it would only trade with without the effect', async () => {
      const { score, vanilla } = await getAttackScores(killer.id);
      expect(vanilla).toBeLessThan(0);
      expect(score).toBeGreaterThan(0);
    });

    it('only values the weaker retaliation', async () => {
      const surviving = await getAttackScores(sturdy.id);
      const destroyed = await getAttackScores(frail.id);

      const destroyedGain = destroyed.score - destroyed.vanilla;
      expect(destroyedGain).toBeGreaterThan(0);
      // a surviving target gets its attack back
      expect(surviving.score - surviving.vanilla).toBeCloseTo(destroyedGain);
    });

    it('gains nothing from weakening a minion without attack', async () => {
      const { score, vanilla } = await getAttackScores(harmless.id);
      expect(score).toBe(vanilla);
    });
  });
});
