import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateMinionMovementReward, getCommandmentAt } from '../../src/ai/evaluation';
import type { BoardSpace } from '../../src/board/board-space.entity';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { RootedModifier } from '../../src/modifier/modifiers/rooted.modifier';
import { StunnedModifier } from '../../src/modifier/modifiers/stunned.modifier';
import { isWall } from '../../src/modifier/modifiers/wall.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Battlefield = typeof LEFT | typeof RIGHT;

const makeMinion = (
  id: string,
  commandment: number,
  atk: number,
  maxHp: number
): MinionBlueprint => ({
  ...makeTestMinion({ id, manaSupply: 2, maxHp, atk }),
  commandment
});

const filler = makeMinion('test-filler', 1, 2, 4);
const giant = makeMinion('test-giant', 3, 6, 8);

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

const isStunned = (minion: MinionCard) => minion.modifiers.has(StunnedModifier);

describe('Vanar spells', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async (config: { SHOULD_PAY_MANA?: boolean } = {}) => {
    const session = await TestSession.builder()
      .withBlueprints(filler, giant)
      .withConfig({ SHOULD_PAY_MANA: false, ...config })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const add = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: 'base' | Battlefield,
    index: number,
    blueprintId: string = filler.id
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const isCard = (target: AnyCard | BoardSpace): target is AnyCard =>
    'blueprint' in target;

  const waitForInteraction = (session: TestSession, state: string) =>
    vi.waitFor(() => {
      expect(session.interaction.state).toBe(state);
      expect(session.game.inputSystem.isPaused).toBe(true);
    });

  const cast = async (
    session: TestSession,
    blueprintId: string,
    target: AnyCard | BoardSpace = session.getBoardSpace(p1, LEFT, 0),
    // the answer to its "Choose one"
    choice?: string,
    // the space it asks for after its target
    space?: BoardSpace
  ) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, spell.id);
    await waitForInteraction(
      session,
      isCard(target)
        ? INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        : INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
    );
    await session.dispatch(
      isCard(target)
        ? { type: 'selectCardOnBoard', payload: { playerId: p1, cardId: target.id } }
        : { type: 'selectSpaceOnBoard', payload: { playerId: p1, id: target.id } }
    );
    if (choice) {
      await waitForInteraction(session, INTERACTION_STATES.ASK_QUESTION);
      await session.dispatch({
        type: 'answerQuestion',
        payload: { playerId: p1, id: choice }
      });
    }
    if (space) {
      await waitForInteraction(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: space.id }
      });
    }
    await playing;
    await vi.waitFor(() => expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE));
  };

  const probe = async <T>(
    session: TestSession,
    blueprintId: string,
    read: (spell: SpellCard) => T
  ) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    const result = read(spell);
    await spell.sendToBanishPile();
    return result;
  };

  const canPlay = (session: TestSession, blueprintId: string) =>
    probe(session, blueprintId, spell => spell.blueprint.canPlay(session.game, spell));

  const evaluatePlay = (session: TestSession, blueprintId: string) =>
    probe(session, blueprintId, spell =>
      spell.blueprint.aiHints.shouldPlay(session.game, spell)
    );

  const nextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as TestPlayerId);
    await session.pass(first.opponent.id as TestPlayerId);
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );
  };

  const cardAt = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: Battlefield,
    index: number
  ) => session.getBoardSpace(playerId, zone, index).card as MinionCard | null;

  describe('Chromatic Cold', () => {
    it.each(['ice-barrier', 'frigid-spines', 'frost-well'])(
      'can summon %s',
      async wall => {
        const session = await start();

        await cast(session, 'chromatic-cold', session.getBoardSpace(p1, LEFT, 1), wall);

        expect(cardAt(session, p1, LEFT, 1)?.blueprintId).toBe(wall);
      }
    );

    it('gives a Wall on an enemy space to the opponent', async () => {
      const session = await start();

      await cast(
        session,
        'chromatic-cold',
        session.getBoardSpace(p2, RIGHT, 0),
        'frigid-spines'
      );

      expect(cardAt(session, p2, RIGHT, 0)?.player.id).toBe(p2);
    });
  });

  describe('Flash Freeze', () => {
    it('stuns an enemy and keeps the initiative', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);

      await cast(session, 'flash-freeze', enemy);

      expect(isStunned(enemy)).toBe(true);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('cannot target a minion in the base', async () => {
      const session = await start();
      await add(session, p2, 'base', 0);

      expect(await canPlay(session, 'flash-freeze')).toBe(false);
    });

    it('is worthless on an enemy that cannot act anymore', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'flash-freeze')).toBeGreaterThan(0);

      await enemy.exhaust();

      expect(await evaluatePlay(session, 'flash-freeze')).toBe(0);
    });
  });

  describe('Frigid Corona', () => {
    // two Stunned enemies there once it is cast on the first one, and one elsewhere
    const startWithStunned = async () => {
      const session = await start({ SHOULD_PAY_MANA: true });
      const enemy = await add(session, p2, LEFT, 0);
      const stunned = await add(session, p2, LEFT, 1);
      const elsewhere = await add(session, p2, RIGHT, 0);
      await add(session, p2, LEFT, 2);
      for (const minion of [stunned, elsewhere]) {
        await minion.modifiers.add(
          new StunnedModifier(session.game, minion, { amount: 1 })
        );
      }
      return { session, enemy, stunned };
    };

    const castCorona = async (session: TestSession, mana: number, target: MinionCard) => {
      const { cardManager } = session.player1;
      const [hand, reserve] = [cardManager.hand.length, cardManager.reserve.size];
      await giveInitiativeTo(session, p1);
      session.player1.manaManager.set(mana);
      await cast(session, 'frigid-corona', target);
      return {
        drawn: cardManager.hand.length - hand,
        reserved: cardManager.reserve.size - reserve,
        mana: session.player1.mana
      };
    };

    it('stuns an enemy and draws a card for each Stunned enemy there', async () => {
      const { session, enemy } = await startWithStunned();
      expect(await castCorona(session, 3, enemy)).toEqual({
        drawn: 2,
        reserved: 0,
        mana: 2
      });
      expect(isStunned(enemy)).toBe(true);
    });

    it('reserves them instead with 4 mana, and costs 4', async () => {
      const { session, enemy } = await startWithStunned();
      expect(await castCorona(session, 5, enemy)).toEqual({
        drawn: 0,
        reserved: 2,
        mana: 1
      });
      expect(isStunned(enemy)).toBe(true);
    });

    it('still counts a target that was already Stunned', async () => {
      const { session, stunned } = await startWithStunned();
      expect((await castCorona(session, 2, stunned)).drawn).toBe(1);
    });

    it('does not draw past a full hand', async () => {
      const { session, enemy } = await startWithStunned();
      while (session.getCardsInHand(p1).length < 9) {
        await session.addCardToHand(p1, filler.id);
      }
      expect((await castCorona(session, 2, enemy)).drawn).toBe(1);
    });
  });

  describe('Frostfire', () => {
    it('deals 2 damage', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);

      await cast(session, 'frostfire', enemy);

      expect(enemy.remainingHp).toBe(6);
    });

    it('deals 4 damage to a Stunned minion, which stays Stunned', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);
      await cast(session, 'flash-freeze', enemy);

      await cast(session, 'frostfire', enemy);

      expect(enemy.remainingHp).toBe(4);
      expect(isStunned(enemy)).toBe(true);
    });

    it('can break an ally Ice Barrier', async () => {
      const session = await start();
      const barrier = await add(session, p1, LEFT, 0, 'ice-barrier');
      const enemy = await add(session, p2, LEFT, 0);

      await cast(session, 'frostfire', barrier);

      expect(isStunned(enemy)).toBe(true);
    });
  });

  describe('Hailstone Prison', () => {
    it("recalls a minion to its owner's hand, and leaves its space empty", async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 2);

      await cast(session, 'hailstone-prison', enemy);

      expect(session.getCardsInHand(p2).some(card => card.equals(enemy))).toBe(true);
      expect(cardAt(session, p2, LEFT, 2)).toBeNull();
    });

    it('can be used on an ally, tokens included', async () => {
      const session = await start();
      const wall = await add(session, p1, LEFT, 0, 'ice-barrier');

      await cast(session, 'hailstone-prison', wall);

      expect(wall.location).toBe(CARD_LOCATIONS.HAND);
    });

    it('needs a minion at a battlefield, with room in the hand of its owner', async () => {
      const session = await start();
      await add(session, p2, 'base', 0);
      expect(await canPlay(session, 'hailstone-prison')).toBe(false);

      await add(session, p2, LEFT, 0);
      expect(await canPlay(session, 'hailstone-prison')).toBe(true);

      while (session.getCardsInHand(p2).length < 10) {
        await session.addCardToHand(p2, filler.id);
      }
      expect(await canPlay(session, 'hailstone-prison')).toBe(false);
    });

    it('is worth it for the AI against an enemy, not an ally', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, giant.id);
      expect(await evaluatePlay(session, 'hailstone-prison')).toBeLessThanOrEqual(0);
      await add(session, p2, RIGHT, 0, giant.id);
      expect(await evaluatePlay(session, 'hailstone-prison')).toBeGreaterThan(0);
    });
  });

  describe('Ice Block', () => {
    it('stuns an ally and makes it take 2 less damage until the end of the turn', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);

      await cast(session, 'ice-block', ally);
      await ally.takeDamage(enemy, new AbilityDamage(2));
      expect(ally.remainingHp).toBe(4);
      expect(isStunned(ally)).toBe(true);

      await ally.takeDamage(enemy, new AbilityDamage(3));
      expect(ally.remainingHp).toBe(3);
      expect(isStunned(ally)).toBe(true);

      await nextTurn(session);
      await ally.takeDamage(enemy, new AbilityDamage(1));
      expect(ally.remainingHp).toBe(2);
    });

    it("adds up with the minion's own Tough, and leaves it when it ends", async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, 'phalanxar');
      const enemy = await add(session, p2, LEFT, 0);
      const damageTaken = () => new AbilityDamage(10).getFinalAmount(ally);
      const before = damageTaken();
      expect(before).toBeLessThan(10);

      await cast(session, 'ice-block', ally);
      expect(damageTaken()).toBe(before - 2);

      await nextTurn(session);
      expect(damageTaken()).toBe(before);
      expect(enemy.isAlive).toBe(true);
    });

    it('can target an enemy, which the AI finds worth it', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'ice-block')).toBeGreaterThan(0);

      await cast(session, 'ice-block', enemy);

      expect(isStunned(enemy)).toBe(true);
      expect(new AbilityDamage(3).getFinalAmount(enemy)).toBe(1);
    });

    it('is worth playing on an ally that already acted when it saves it', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      // leaves the ally as the only target to evaluate
      await enemy.addInterceptor('canBeTargeted', () => false);
      expect(await evaluatePlay(session, 'ice-block')).toBeLessThan(0);

      await ally.exhaust();
      expect(await evaluatePlay(session, 'ice-block')).toBe(0);

      await ally.takeDamage(ally, new AbilityDamage(2));
      expect(await evaluatePlay(session, 'ice-block')).toBeGreaterThan(0);
    });
  });

  describe('Blinding Snowstorm', () => {
    it('does not affect the minions already there', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 1);

      await cast(session, 'blinding-snowstorm');

      expect(isStunned(ally)).toBe(false);
      expect(isStunned(enemy)).toBe(false);
    });

    it('is worth playing to keep enemies in their base away', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'blinding-snowstorm')).toBe(0);

      await add(session, p2, 'base', 0, giant.id);

      expect(await evaluatePlay(session, 'blinding-snowstorm')).toBeGreaterThan(0);
    });

    it('stuns the minions moving there for the rest of the turn', async () => {
      const session = await start();
      const enemy = await add(session, p2, 'base', 0);
      const late = await add(session, p2, 'base', 1);
      const elsewhere = await add(session, p2, 'base', 2);
      await cast(session, 'blinding-snowstorm');
      const { game } = session;
      expect(getCommandmentAt(game, enemy.player, enemy, LEFT)).toBe(0);
      expect(getCommandmentAt(game, enemy.player, enemy, RIGHT)).toBe(1);
      expect(
        evaluateMinionMovementReward(game, enemy, session.getBoardSpace(p2, LEFT, 0))
      ).toBeLessThan(0);

      await enemy.move(LEFT, 0);
      await elsewhere.move(RIGHT, 0);
      expect(isStunned(enemy)).toBe(true);
      expect(isStunned(elsewhere)).toBe(false);

      await nextTurn(session);
      await late.move(LEFT, 1);
      expect(isStunned(enemy)).toBe(false);
      expect(isStunned(late)).toBe(false);
    });
  });

  describe('Boundless Courage', () => {
    it('gives a lone ally +1/+3/+3 for each enemy there, for good', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await add(session, p2, LEFT, 0);
      const wall = await add(session, p2, LEFT, 1, 'frigid-spines');
      await add(session, p2, RIGHT, 0);

      await cast(session, 'boundless-courage', ally);
      await wall.destroy(ally);
      await nextTurn(session);

      expect([ally.commandment, ally.atk, ally.maxHp]).toEqual([3, 8, 10]);
    });

    it('needs an ally alone against enemies', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0);
      expect(await canPlay(session, 'boundless-courage')).toBe(false);

      await add(session, p2, LEFT, 0);
      expect(await canPlay(session, 'boundless-courage')).toBe(true);

      await add(session, p1, LEFT, 1);
      expect(await canPlay(session, 'boundless-courage')).toBe(false);
    });
  });

  describe("Winter's Wake", () => {
    it('turns ally Walls into minions that stay, move and score', async () => {
      const session = await start();
      const spines = await add(session, p1, LEFT, 0, 'frigid-spines');
      const enemyWall = await add(session, p2, LEFT, 0, 'ice-barrier');
      const other = await add(session, p1, LEFT, 1);

      await cast(session, 'winters-wake');

      expect([spines.commandment, spines.atk, spines.maxHp]).toEqual([1, 3, 4]);
      expect(isWall(spines)).toBe(false);
      expect(spines.serialize().description).not.toContain('Wall');
      expect(isWall(enemyWall)).toBe(true);
      expect(other.atk).toBe(2);
      await giveInitiativeTo(session, p1);
      expect(spines.canScore).toBe(true);
      expect(spines.canMoveManually).toBe(true);
      expect(spines.canAttackManually(enemyWall)).toBe(true);

      await nextTurn(session);
      expect(spines.location).toBe(LEFT);
      expect(enemyWall.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('keeps the other effects of the Walls', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, 'frost-well');
      const barrier = await add(session, p1, LEFT, 1, 'ice-barrier');
      const rooted = await add(session, p2, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 1);

      await cast(session, 'winters-wake');
      await nextTurn(session);
      expect(rooted.modifiers.has(RootedModifier)).toBe(true);
      expect(isStunned(enemy)).toBe(false);

      await barrier.destroy(enemy);
      expect(isStunned(enemy)).toBe(true);
    });

    it('makes them Walls again once they leave the board', async () => {
      const session = await start();
      const spines = await add(session, p1, LEFT, 0, 'frigid-spines');
      await cast(session, 'winters-wake');

      await spines.addToHand();
      expect(isWall(spines)).toBe(true);
      expect(spines.atk).toBe(2);

      await spines.playImmediatelyAt(session.getBoardSpace(p1, LEFT, 0), {
        shouldExhaust: false
      });
      await nextTurn(session);
      expect(spines.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('cannot be played without an ally Wall', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0);
      await add(session, p2, LEFT, 0, 'ice-barrier');

      expect(await canPlay(session, 'winters-wake')).toBe(false);
    });
  });

  describe('Aspect of the Fox', () => {
    it('transforms an enemy without destroying it', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 1, 'fenrir-warmaster');
      const { reserve } = session.game.playerSystem.getPlayerById(p1)!.cardManager;

      await cast(session, 'aspect-of-the-fox', enemy);

      const ravager = cardAt(session, p2, LEFT, 1)!;
      expect(ravager.blueprintId).toBe('ravager');
      expect(ravager.player.id).toBe(p2);
      // Fenrir Warmaster did not leave a Ghost Wolf
      expect(ravager.player.minions).toHaveLength(1);
      expect(reserve.size).toBe(0);
    });

    it('reserves a card if the minion was Stunned, and ends the stun', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);
      await cast(session, 'flash-freeze', enemy);
      const { reserve } = session.game.playerSystem.getPlayerById(p1)!.cardManager;

      await cast(session, 'aspect-of-the-fox', enemy);

      expect(isStunned(cardAt(session, p2, LEFT, 0)!)).toBe(false);
      expect(reserve.size).toBe(1);
    });

    it('leaves an exhausted minion exhausted', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);
      await enemy.exhaust();

      await cast(session, 'aspect-of-the-fox', enemy);

      expect(cardAt(session, p2, LEFT, 0)!.isExhausted).toBe(true);
    });
  });

  describe('Aspect of the Drake', () => {
    it('turns an exhausted ally into a ready White Wyvern', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await ally.exhaust();

      await cast(session, 'aspect-of-the-drake', ally);

      const wyvern = cardAt(session, p1, LEFT, 0)!;
      expect(wyvern.blueprintId).toBe('white-wyvern');
      expect(wyvern.isExhausted).toBe(false);
      expect(wyvern.canMoveBetweenBattlefields).toBe(true);
    });

    it('makes a Wall outlive the turn', async () => {
      const session = await start();
      const barrier = await add(session, p1, LEFT, 0, 'ice-barrier');

      await cast(session, 'aspect-of-the-drake', barrier);
      await nextTurn(session);

      expect(cardAt(session, p1, LEFT, 0)?.blueprintId).toBe('white-wyvern');
    });

    it('cannot target an enemy', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0);

      expect(await canPlay(session, 'aspect-of-the-drake')).toBe(false);
    });
  });

  describe('Aspect of the Mountain', () => {
    it('damages all other minions at the battlefield', async () => {
      const session = await start();
      const target = await add(session, p1, LEFT, 0);
      const ally = await add(session, p1, LEFT, 1);
      const enemy = await add(session, p2, LEFT, 0);
      const elsewhere = await add(session, p2, RIGHT, 0);

      await cast(session, 'aspect-of-the-mountain', target);

      const elemental = cardAt(session, p1, LEFT, 0)!;
      expect(elemental.blueprintId).toBe('seismic-elemental');
      expect(elemental.remainingHp).toBe(6);
      expect([ally, enemy, elsewhere].map(minion => minion.remainingHp)).toEqual([
        2, 2, 4
      ]);
    });

    it('breaks an ally Ice Barrier, and the enemy in front stays Stunned', async () => {
      const session = await start();
      const target = await add(session, p1, LEFT, 0);
      const barrier = await add(session, p1, LEFT, 1, 'ice-barrier');
      const enemy = await add(session, p2, LEFT, 1);

      await cast(session, 'aspect-of-the-mountain', target);

      expect(barrier.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(enemy.remainingHp).toBe(2);
      expect(isStunned(enemy)).toBe(true);
    });

    it('only transforms a minion in the base', async () => {
      const session = await start();
      const target = await add(session, p1, 'base', 0);
      const ally = await add(session, p1, 'base', 1);

      await cast(session, 'aspect-of-the-mountain', target);

      expect(session.getBoardSpace(p1, 'base', 0).card?.blueprintId).toBe(
        'seismic-elemental'
      );
      expect(ally.remainingHp).toBe(4);
    });
  });

  describe('Mark of Solitude', () => {
    const statsOf = (minion: MinionCard) => [
      minion.commandment,
      minion.atk,
      minion.maxHp
    ];

    // moved in rather than put there: a bonus is only checked again when something happens
    const joinedBy = async (session: TestSession) => {
      const other = await add(session, p1, 'base', 5);
      await other.moveToSpace(session.getBoardSpace(p1, LEFT, 1));
      return other;
    };

    it('gives +2/+2/+2 only while the minion has no allies at its battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, 'base', 0);
      await add(session, p2, LEFT, 0);
      await cast(session, 'mark-of-solitude', ally);
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([1, 2, 4]));

      await ally.moveToSpace(session.getBoardSpace(p1, LEFT, 0));
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([3, 4, 6]));

      const other = await joinedBy(session);
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([1, 2, 4]));

      await other.destroy(other);
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([3, 4, 6]));
    });

    it('destroys the minion if it loses the bonus with too much damage', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await cast(session, 'mark-of-solitude', ally);
      await ally.takeDamage(ally, new AbilityDamage(4));
      expect(ally.isAlive).toBe(true);

      await joinedBy(session);

      await vi.waitFor(() => expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE));
    });

    it('adds up with another one', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);

      await cast(session, 'mark-of-solitude', ally);
      await cast(session, 'mark-of-solitude', ally);
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([5, 6, 8]));

      await joinedBy(session);
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([1, 2, 4]));
    });

    it('ends when the minion leaves the board', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await cast(session, 'mark-of-solitude', ally);

      await ally.addToHand();
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([1, 2, 4]));

      await ally.playImmediatelyAt(session.getBoardSpace(p1, LEFT, 0), {
        shouldExhaust: false
      });
      await vi.waitFor(() => expect(statsOf(ally)).toEqual([1, 2, 4]));
    });

    it('is worth playing on a lone ally, but not on an enemy', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'mark-of-solitude')).toBeLessThan(0);

      await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'mark-of-solitude')).toBeGreaterThan(0);
    });
  });

  describe('Ice Sculpture', () => {
    it('summons a ready copy that is a Wall', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);
      await enemy.takeDamage(enemy, new AbilityDamage(3));

      await cast(
        session,
        'ice-sculpture',
        enemy,
        undefined,
        session.getBoardSpace(p1, LEFT, 2)
      );
      await giveInitiativeTo(session, p1);

      const copy = cardAt(session, p1, LEFT, 2)!;
      expect(copy.blueprintId).toBe(giant.id);
      expect(copy.remainingHp).toBe(8);
      expect(isWall(copy)).toBe(true);
      expect(copy.canAttackManually(enemy)).toBe(false);
      expect(copy.canScore).toBe(false);

      await nextTurn(session);
      expect(cardAt(session, p1, LEFT, 2)).toBeNull();
      expect(enemy.location).toBe(LEFT);
    });

    it('triggers the On Enter effects of the copy, for its player', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, 'gloomchaser');
      const wraithlings = (playerId: TestPlayerId) =>
        session
          .getPlayer(playerId)
          .minions.filter(minion => minion.blueprintId === 'wraithling');

      await cast(
        session,
        'ice-sculpture',
        enemy,
        undefined,
        session.getBoardSpace(p1, LEFT, 1)
      );

      await vi.waitFor(() => expect(wraithlings(p1)).toHaveLength(1));
      expect(wraithlings(p1)[0].location).toBe(CARD_LOCATIONS.BASE);
      expect(wraithlings(p2)).toHaveLength(0);
    });

    it("makes a copy that stays with Winter's Wake", async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, giant.id);
      await cast(
        session,
        'ice-sculpture',
        ally,
        undefined,
        session.getBoardSpace(p1, LEFT, 1)
      );
      await cast(session, 'winters-wake');

      await nextTurn(session);

      expect(cardAt(session, p1, LEFT, 1)?.atk).toBe(7);
    });

    it('needs room on its side of the battlefield', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0);
      expect(await canPlay(session, 'ice-sculpture')).toBe(true);

      for (const index of [0, 1, 2]) await add(session, p1, LEFT, index);

      // the enemy is out of reach, and so are the allies next to it
      expect(await canPlay(session, 'ice-sculpture')).toBe(false);
    });
  });

  describe('Spirit of the Wild', () => {
    it('readies all allies, with 1 less influence until the end of the turn', async () => {
      const session = await start();
      const big = await add(session, p1, LEFT, 0, giant.id);
      const small = await add(session, p1, LEFT, 1);
      const inBase = await add(session, p1, 'base', 0);
      const ready = await add(session, p1, RIGHT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      for (const minion of [big, small, inBase, enemy]) await minion.exhaust();
      const minions = [big, small, inBase, ready, enemy];

      await cast(session, 'spirit-of-the-wild');

      expect(minions.map(minion => minion.isExhausted)).toEqual([
        false,
        false,
        false,
        false,
        true
      ]);
      expect(minions.map(minion => minion.commandment)).toEqual([2, 0, 0, 0, 1]);

      await nextTurn(session);
      expect(minions.map(minion => minion.commandment)).toEqual([3, 1, 1, 1, 1]);
    });

    it('adds up, without going below 0', async () => {
      const session = await start();
      const big = await add(session, p1, LEFT, 0, giant.id);
      const small = await add(session, p1, LEFT, 1);

      await cast(session, 'spirit-of-the-wild');
      await cast(session, 'spirit-of-the-wild');

      expect([big.commandment, small.commandment]).toEqual([1, 0]);
    });

    it('is only worth playing with exhausted allies', async () => {
      const session = await start();
      expect(await canPlay(session, 'spirit-of-the-wild')).toBe(false);

      const ally = await add(session, p1, LEFT, 0, giant.id);
      expect(await evaluatePlay(session, 'spirit-of-the-wild')).toBeLessThan(0);

      await ally.exhaust();
      expect(await evaluatePlay(session, 'spirit-of-the-wild')).toBeGreaterThan(0);
    });
  });
});
