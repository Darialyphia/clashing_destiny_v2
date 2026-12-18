import { afterEach, describe, expect, it } from 'vitest';
import { stats } from '../../src/ai/ai-score';
import { AIEvaluationInterceptorMixin } from '../../src/ai/ai-evaluation-interceptor.mixin';
import {
  evaluateCardsGained,
  evaluateDamage,
  evaluateDestroy,
  evaluateExhaust,
  getCommandmentAt,
  evaluateHeal,
  evaluateMinionMovementReward,
  evaluateMinionThreatOnBoard
} from '../../src/ai/evaluation';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { GAME_PHASES } from '../../src/game/game.enums';
import { Modifier } from '../../src/modifier/modifier.entity';
import type { Player } from '../../src/player/player.entity';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Zone = 'base' | typeof LEFT | typeof RIGHT;
const HEAL = 2;

// 1 atk, 4 hp
const sturdy = makeTestMinion({ id: 'test-sturdy', manaSupply: 2, maxHp: 4 });
// 4 atk, 4 hp: strong enough to be restrained by Restrain the Beast
const beast: MinionBlueprint = {
  ...makeTestMinion({ id: 'test-beast', manaSupply: 2, maxHp: 4 }),
  atk: 4
};

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AI evaluation interceptors', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  // the location is put in player 1's Location deck: it ends up on one of the battlefields
  const start = async (locationId?: string) => {
    const session = await TestSession.builder()
      .withBlueprints(sturdy, beast)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck([
        ...deckOf(sturdy.id, 10),
        ...(locationId ? deckOf(locationId, 4) : [])
      ])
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
    zone: Zone,
    index: number
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  /**
   * starts a game with the location on one battlefield
   * returns the battlefield it is on, and the other one
   */
  const startWithLocation = async (locationId: string) => {
    const session = await start(locationId);
    const isAt = (key: 'leftBattlefield' | 'rightBattlefield') =>
      [session.player1, session.player2].some(
        player => player.boardSide[key].locationCard?.blueprintId === locationId
      );
    const here = isAt('leftBattlefield') ? LEFT : RIGHT;
    expect(isAt(here === LEFT ? 'leftBattlefield' : 'rightBattlefield')).toBe(true);
    return { session, here, elsewhere: here === LEFT ? RIGHT : LEFT };
  };

  // also emits game events, which is when modifiers check whether they are enabled
  const damage = (minion: MinionCard, amount: number) =>
    minion.takeDamage(minion, new AbilityDamage(amount));

  describe('evaluateDamage', () => {
    it('is worth the threat of an enemy it destroys', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, sturdy.id, LEFT, 0);
      await damage(enemy, 3);

      expect(
        evaluateDamage(session.game, session.player1, enemy, new AbilityDamage(1))
      ).toBe(evaluateMinionThreatOnBoard(session.game, enemy));
    });

    it('is worth less than destroying it when the enemy survives', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, sturdy.id, LEFT, 0);
      const value = evaluateDamage(
        session.game,
        session.player1,
        enemy,
        new AbilityDamage(1)
      );

      expect(value).toBeGreaterThan(0);
      expect(value).toBeLessThan(evaluateMinionThreatOnBoard(session.game, enemy));
    });

    it('is negative on an ally', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, sturdy.id, LEFT, 0);
      await damage(ally, 3);

      expect(
        evaluateDamage(session.game, session.player1, ally, new AbilityDamage(1))
      ).toBe(-evaluateMinionThreatOnBoard(session.game, ally));
    });
  });

  describe('Sunriser', () => {
    /**
     * Sunriser and a damaged minion of its owner on the left battlefield, facing an enemy one hit from death
     * the damaged minion has 3 hp left: a heal restores 1 hp, and the enemy's 1 atk cannot destroy it
     */
    const setup = async (sunriserOwner: TestPlayerId) => {
      const session = await start();
      const opponent = sunriserOwner === p1 ? p2 : p1;
      const sunriser = await addMinion(session, sunriserOwner, 'sunriser', LEFT, 0);
      const hurtAlly = await addMinion(session, sunriserOwner, sturdy.id, LEFT, 1);
      const hurtAllyInBase = await addMinion(
        session,
        sunriserOwner,
        sturdy.id,
        'base',
        0
      );
      const enemy = await addMinion(session, opponent, sturdy.id, LEFT, 0);
      await damage(hurtAlly, 1);
      await damage(hurtAllyInBase, 1);
      await damage(enemy, 3);

      return { session, sunriser, hurtAlly, hurtAllyInBase, enemy };
    };

    it('adds the damage dealt to enemies to healing an ally on its battlefield', async () => {
      const { session, hurtAlly, enemy } = await setup(p1);

      expect(evaluateHeal(session.game, session.player1, hurtAlly, HEAL)).toBe(
        stats(1) + evaluateMinionThreatOnBoard(session.game, enemy)
      );
    });

    it('does not change healing an ally elsewhere', async () => {
      const { session, hurtAllyInBase } = await setup(p1);

      expect(evaluateHeal(session.game, session.player1, hurtAllyInBase, HEAL)).toBe(
        stats(1)
      );
    });

    it('makes healing next to an enemy Sunriser worse than the heal alone', async () => {
      const { session, hurtAlly: enemyHurtAlly, enemy: ownMinion } = await setup(p2);

      expect(evaluateHeal(session.game, session.player1, enemyHurtAlly, HEAL)).toBe(
        -stats(1) - evaluateMinionThreatOnBoard(session.game, ownMinion)
      );
    });

    it('stops adjusting heals once it leaves the battlefield', async () => {
      const { session, sunriser, hurtAlly } = await setup(p1);
      await sunriser.destroy(sunriser);

      expect(evaluateHeal(session.game, session.player1, hurtAlly, HEAL)).toBe(stats(1));
    });
  });

  describe('hidden cards', () => {
    const BONUS = 1000;

    const addHealBonus = async (session: TestSession, card: AnyCard) => {
      await card.modifiers.add(
        new Modifier('test-heal-bonus', session.game, card, {
          mixins: [
            new AIEvaluationInterceptorMixin(session.game, {
              key: 'heal',
              interceptor: value => value + BONUS
            })
          ]
        })
      );
    };

    const evaluateHealFor = (session: TestSession, player: Player, target: MinionCard) =>
      session.game.aiEvaluation.evaluate('heal', 0, {
        player,
        target,
        amount: HEAL,
        restoredHp: HEAL
      });

    it('only adjusts the evaluations of the player who knows the card', async () => {
      const session = await start();
      const target = await addMinion(session, p1, sturdy.id, LEFT, 0);
      const cardInHand = await session.addCardToHand(p2, sturdy.id);
      await addHealBonus(session, cardInHand);

      expect(evaluateHealFor(session, session.player1, target)).toBe(0);
      expect(evaluateHealFor(session, session.player2, target)).toBe(BONUS);
    });

    it('adjusts everyone once the card is on the board', async () => {
      const session = await start();
      const target = await addMinion(session, p1, sturdy.id, LEFT, 0);
      const minion = await addMinion(session, p2, sturdy.id, LEFT, 0);
      await addHealBonus(session, minion);

      expect(evaluateHealFor(session, session.player1, target)).toBe(BONUS);
    });
  });

  /**
   * evaluates only what cards in play add to an evaluation, starting from a neutral value
   */
  const AI_VALUE = 50;

  describe('destroy', () => {
    it('is worth the threat of the destroyed minion', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, sturdy.id, LEFT, 0);
      const ally = await addMinion(session, p1, sturdy.id, LEFT, 1);
      const threat = evaluateMinionThreatOnBoard(session.game, enemy);

      expect(evaluateDestroy(session.game, session.player1, enemy)).toBe(threat);
      expect(evaluateDestroy(session.game, session.player1, ally)).toBe(-threat);
    });

    it('Crystal Caverns: destroying a minion there draws its owner a card', async () => {
      const { session, here, elsewhere } = await startWithLocation('crystal-caverns');
      const enemyHere = await addMinion(session, p2, sturdy.id, here, 0);
      const enemyElsewhere = await addMinion(session, p2, sturdy.id, elsewhere, 0);
      const threat = evaluateMinionThreatOnBoard(session.game, enemyHere);

      expect(evaluateDestroy(session.game, session.player1, enemyHere)).toBe(
        threat + evaluateCardsGained(session.player2, session.player1)
      );
      expect(evaluateDestroy(session.game, session.player1, enemyElsewhere)).toBe(threat);
    });
  });

  describe('move', () => {
    it('Obsidian Woods: moving there for a kill is not worth it anymore', async () => {
      const { session, here, elsewhere } = await startWithLocation('obsidian-woods');
      const minion = await addMinion(session, p1, sturdy.id, 'base', 0);
      // one hit from death on both battlefields: worth moving there to destroy them
      const enemyHere = await addMinion(session, p2, sturdy.id, here, 0);
      const enemyElsewhere = await addMinion(session, p2, sturdy.id, elsewhere, 0);
      await damage(enemyHere, 3);
      await damage(enemyElsewhere, 3);

      const moveTo = (zone: Zone) =>
        evaluateMinionMovementReward(
          session.game,
          minion,
          session.getBoardSpace(p1, zone, 0)
        );

      expect(moveTo(elsewhere)).toBeGreaterThan(0);
      expect(moveTo(here)).toBeLessThan(0);
    });

    it('Obsidian Woods: moving there costs the exhaustion', async () => {
      const { session, here } = await startWithLocation('obsidian-woods');
      const minion = await addMinion(session, p1, sturdy.id, 'base', 0);

      expect(
        session.game.aiEvaluation.evaluate('move', AI_VALUE, {
          player: session.player1,
          minion,
          space: session.getBoardSpace(p1, here, 0)
        })
      ).toBe(evaluateExhaust(session.game, session.player1, minion));
    });

    it('Restrain the Beast: only minions with enough attack are exhausted', async () => {
      const { session, here } = await startWithLocation('restrain-the-beast');
      const weak = await addMinion(session, p1, sturdy.id, 'base', 0);
      const strong = await addMinion(session, p1, beast.id, 'base', 1);

      const moveHere = (minion: MinionCard) =>
        session.game.aiEvaluation.evaluate('move', AI_VALUE, {
          player: session.player1,
          minion,
          space: session.getBoardSpace(p1, here, 0)
        });

      expect(moveHere(weak)).toBe(AI_VALUE);
      expect(moveHere(strong)).toBe(
        evaluateExhaust(session.game, session.player1, strong)
      );
    });

    it('Starfire Scarab: an enemy moving there takes its damage', async () => {
      const session = await start();
      await addMinion(session, p2, 'starfire-scarab', LEFT, 0);
      const healthy = await addMinion(session, p1, sturdy.id, 'base', 0);
      const fragile = await addMinion(session, p1, sturdy.id, 'base', 1);
      // 2 hp left: the scarab's 2 damage destroys it
      await damage(fragile, 2);

      const moveToScarab = (minion: MinionCard) =>
        session.game.aiEvaluation.evaluate('move', AI_VALUE, {
          player: session.player1,
          minion,
          space: session.getBoardSpace(p1, LEFT, 0)
        });

      expect(moveToScarab(healthy)).toBe(
        AI_VALUE +
          evaluateDamage(session.game, session.player1, healthy, new AbilityDamage(2))
      );
      expect(moveToScarab(fragile)).toBe(
        evaluateDestroy(session.game, session.player1, fragile)
      );
    });
  });

  describe('score', () => {
    const evaluateScore = (session: TestSession, minion: MinionCard) =>
      session.game.aiEvaluation.evaluate('score', AI_VALUE, {
        player: minion.player,
        minion
      });

    it('Alcuin Loremaster: scoring there gives its owner a card', async () => {
      const session = await start();
      await addMinion(session, p2, 'alcuin-loremaster', LEFT, 0);
      const scorerHere = await addMinion(session, p1, sturdy.id, LEFT, 0);
      const scorerElsewhere = await addMinion(session, p1, sturdy.id, RIGHT, 0);
      // emits game events, so the Loremaster's modifier is enabled now that it is on a battlefield
      await damage(scorerHere, 0);

      expect(evaluateScore(session, scorerHere)).toBe(
        AI_VALUE + evaluateCardsGained(session.player2, session.player1)
      );
      expect(evaluateScore(session, scorerElsewhere)).toBe(AI_VALUE);
    });

    it('Red Synja: scoring there takes its damage', async () => {
      const session = await start();
      await addMinion(session, p2, 'red-synja', LEFT, 0);
      const scorer = await addMinion(session, p1, sturdy.id, LEFT, 0);
      // emits game events, so Red Synja's modifier is enabled now that it is on a battlefield
      await damage(scorer, 0);

      expect(evaluateScore(session, scorer)).toBe(
        AI_VALUE +
          evaluateDamage(session.game, session.player1, scorer, new AbilityDamage(3))
      );
    });

    it('The Ostracon: scoring there destroys the scorer', async () => {
      const { session, here, elsewhere } = await startWithLocation('the-ostracon');
      const scorerHere = await addMinion(session, p1, sturdy.id, here, 0);
      const scorerElsewhere = await addMinion(session, p1, sturdy.id, elsewhere, 0);

      expect(evaluateScore(session, scorerHere)).toBe(
        AI_VALUE + evaluateDestroy(session.game, session.player1, scorerHere)
      );
      expect(evaluateScore(session, scorerElsewhere)).toBe(AI_VALUE);
    });

    it('Ashes of Pain: scoring there takes its damage', async () => {
      const { session, here } = await startWithLocation('ashes-of-pain');
      const scorer = await addMinion(session, p1, sturdy.id, here, 0);

      expect(evaluateScore(session, scorer)).toBe(
        AI_VALUE +
          evaluateDamage(session.game, session.player1, scorer, new AbilityDamage(1))
      );
    });
  });

  describe('commandment', () => {
    it('Forgotten Marsh: a minion coming there would score with 2 less commandment', async () => {
      const { session, here, elsewhere } = await startWithLocation('austerity');
      const inBase = await addMinion(session, p1, 'gorehorn', 'base', 0);
      const there = await addMinion(session, p1, 'gorehorn', here, 0);
      const inHand = (await session.addCardToHand(p1, 'gorehorn')) as MinionCard;
      const commandmentAt = (minion: MinionCard, zone: typeof LEFT | typeof RIGHT) =>
        getCommandmentAt(session.game, session.player1, minion, zone);

      expect(commandmentAt(inBase, here)).toBe(0);
      expect(commandmentAt(inHand, here)).toBe(0);
      // the aura already applies to it
      expect(commandmentAt(there, here)).toBe(0);
      expect(commandmentAt(inBase, elsewhere)).toBe(2);
    });

    it('Forgotten Marsh: moving there to score is not worth it anymore', async () => {
      const { session, here, elsewhere } = await startWithLocation('austerity');
      const gorehorn = await addMinion(session, p1, 'gorehorn', 'base', 0);
      for (const card of [...session.player1.cardManager.hand]) {
        session.player1.cardManager.discard(card);
      }
      // player 2 leads 1 to 0 on both battlefields: 2 commandment would turn either around
      for (const zone of [here, elsewhere]) {
        const battlefield =
          zone === LEFT
            ? session.player2.boardSide.leftBattlefield
            : session.player2.boardSide.rightBattlefield;
        battlefield.setScore(1);
      }
      const moveTo = (zone: Zone) =>
        evaluateMinionMovementReward(
          session.game,
          gorehorn,
          session.getBoardSpace(p1, zone, 0)
        );

      expect(moveTo(elsewhere)).toBeGreaterThan(0);
      expect(moveTo(here)).toBeLessThan(0);
    });
  });
});
