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

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, giant)
      .withConfig({ SHOULD_PAY_MANA: false })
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
    choice?: string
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
    it('stuns an enemy and reserves a card for each Stunned enemy there', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const stunned = await add(session, p2, LEFT, 1);
      const elsewhere = await add(session, p2, RIGHT, 0);
      await add(session, p2, LEFT, 2);
      await cast(session, 'flash-freeze', stunned);
      await cast(session, 'flash-freeze', elsewhere);
      const { reserve } = session.game.playerSystem.getPlayerById(p1)!.cardManager;
      expect(reserve.size).toBe(0);

      await cast(session, 'frigid-corona', enemy);

      expect(isStunned(enemy)).toBe(true);
      expect(reserve.size).toBe(2);
    });

    it('still reserves a card for an enemy that was already Stunned', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'flash-freeze', enemy);

      await cast(session, 'frigid-corona', enemy);

      const { reserve } = session.game.playerSystem.getPlayerById(p1)!.cardManager;
      expect(reserve.size).toBe(1);
    });
  });

  describe('Frostfire', () => {
    it('deals 2 damage', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);

      await cast(session, 'frostfire', enemy);

      expect(enemy.remainingHp).toBe(6);
    });

    it('deals 4 damage to a Stunned minion, which ends the stun', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);
      await cast(session, 'flash-freeze', enemy);

      await cast(session, 'frostfire', enemy);

      expect(enemy.remainingHp).toBe(4);
      expect(isStunned(enemy)).toBe(false);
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
    it('replaces an enemy with an Ice Barrier of its controller', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 2);

      await cast(session, 'hailstone-prison', enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.RESERVE);
      const barrier = cardAt(session, p2, LEFT, 2);
      expect(barrier?.blueprintId).toBe('ice-barrier');
      expect(barrier?.player.id).toBe(p2);
    });

    it('gives the minion back next turn, and the Ice Barrier stuns what faces it', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'hailstone-prison', enemy);

      await nextTurn(session);

      expect(enemy.location).toBe(CARD_LOCATIONS.HAND);
      expect(isStunned(ally)).toBe(true);
    });

    it('can be used on an ally', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);

      await cast(session, 'hailstone-prison', ally);

      expect(ally.location).toBe(CARD_LOCATIONS.RESERVE);
      expect(cardAt(session, p1, LEFT, 0)?.player.id).toBe(p1);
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
      expect(isStunned(ally)).toBe(false);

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

    it('cannot target an enemy', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0);

      expect(await canPlay(session, 'ice-block')).toBe(false);
    });

    it('is worth playing on an ally that already acted when it saves it', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await add(session, p2, LEFT, 0);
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
});
