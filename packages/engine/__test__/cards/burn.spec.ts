import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardRow } from '../../src/board/board-space.entity';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { BurnModifier } from '../../src/modifier/modifiers/burn.modifier';
import { EmpoweredModifier } from '../../src/modifier/modifiers/empowered.modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

// 5 cards in hand: 10 mana
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });
const dummy = makeTestMinion({ id: 'test-dummy', manaSupply: 1, maxHp: 20 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Burn', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, dummy)
      .withConfig({ CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const addDummy = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: BoardRow,
    index: number
  ) => session.addMinionToBoard(playerId, dummy.id, zone, index);

  const burn = (session: TestSession, target: MinionCard, stacks: number) =>
    target.modifiers.add(new BurnModifier(session.game, target, { stacks }));

  const getBurn = (minion: MinionCard) => minion.modifiers.get(BurnModifier)?.stacks ?? 0;

  const damageTaken = (minion: MinionCard) => minion.maxHp - minion.remainingHp;

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    if (session.game.turnSystem.initiativePlayer.id !== playerId) {
      await session.pass(session.game.turnSystem.initiativePlayer.id as TestPlayerId);
    }
  };

  const score = (session: TestSession, minion: MinionCard) =>
    session.dispatch({
      type: 'score',
      payload: { playerId: minion.player.id, minionId: minion.id }
    });

  const startNextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    while (session.game.turnSystem.elapsedTurns === turn) {
      await session.pass(session.game.turnSystem.initiativePlayer.id as TestPlayerId);
    }
  };

  /**
   * plays a card from the hand of player 1, up to its target selection
   */
  const declarePlay = async (
    session: TestSession,
    blueprintId: string,
    selection: (typeof INTERACTION_STATES)[keyof typeof INTERACTION_STATES]
  ) => {
    await giveInitiativeTo(session, p1);
    const card = await session.addCardToHand(p1, blueprintId);
    const playing = session.declarePlay(p1, card.id);
    await vi.waitFor(() => expect(session.game.interaction.getState()).toBe(selection));
    return { playing };
  };

  describe('keyword', () => {
    it('makes its owner pay for every stack to score, each time', async () => {
      const session = await start();
      const minion = await addDummy(session, p1, LEFT, 0);
      await burn(session, minion, 2);
      await burn(session, minion, 1);
      await giveInitiativeTo(session, p1);
      const { mana } = session.player1;

      await score(session, minion);

      expect(session.player1.mana).toBe(mana - 3);
      expect(getBurn(minion)).toBe(3);
    });

    it('prevents scoring without enough mana', async () => {
      const session = await start();
      const minion = await addDummy(session, p1, LEFT, 0);
      await burn(session, minion, 2);

      session.player1.manaManager.set(2);
      expect(minion.canScore).toBe(true);
      session.player1.manaManager.set(1);
      expect(minion.canScore).toBe(false);
    });

    it('does not let an exhausted minion score', async () => {
      const session = await start();
      const minion = await addDummy(session, p1, LEFT, 0);
      await burn(session, minion, 1);
      await minion.exhaust();

      expect(minion.canScore).toBe(false);
    });

    it('deals no damage at the start of the turn', async () => {
      const session = await start();
      const minion = await addDummy(session, p1, LEFT, 0);
      await burn(session, minion, 2);

      await startNextTurn(session);

      expect(damageTaken(minion)).toBe(0);
    });

    it('goes down by 1 at the start of every turn, until it is gone', async () => {
      const session = await start();
      const minion = await addDummy(session, p1, LEFT, 0);
      await burn(session, minion, 2);

      await startNextTurn(session);
      expect(getBurn(minion)).toBe(1);

      await startNextTurn(session);
      expect(minion.modifiers.has(BurnModifier)).toBe(false);
    });
  });

  describe('Blindscorch', () => {
    it('burns an enemy minion, which cannot attack until the end of the turn', async () => {
      const session = await start();
      const ally = await addDummy(session, p1, LEFT, 0);
      const enemy = await addDummy(session, p2, LEFT, 0);
      expect(enemy.canAttack(ally)).toBe(true);

      const { playing } = await declarePlay(
        session,
        'blindscorch',
        INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
      );
      await session.selectCards(p1, [enemy.id]);
      await playing;

      expect(getBurn(enemy)).toBe(1);
      expect(enemy.canAttack(ally)).toBe(false);

      await startNextTurn(session);

      expect(getBurn(enemy)).toBe(0);
      expect(enemy.canAttack(ally)).toBe(true);
    });
  });

  describe('Combustion', () => {
    it('burns every enemy at the chosen battlefield only', async () => {
      const session = await start();
      const ally = await addDummy(session, p1, LEFT, 0);
      const targets = [
        await addDummy(session, p2, LEFT, 0),
        await addDummy(session, p2, LEFT, 2)
      ];
      const others = [
        ally,
        await addDummy(session, p2, RIGHT, 0),
        await addDummy(session, p2, 'base', 0)
      ];

      const { playing } = await declarePlay(
        session,
        'corpseCombustion',
        INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
      );
      await session.selectSpaces(p1, [session.getBoardSpace(p1, LEFT, 1).id]);
      await playing;

      expect(targets.map(getBurn)).toEqual([2, 2]);
      expect(others.map(getBurn)).toEqual([0, 0, 0]);
    });

    it('cannot be played without an enemy at a battlefield', async () => {
      const session = await start();
      await addDummy(session, p2, 'base', 0);
      await giveInitiativeTo(session, p1);
      const card = await session.addCardToHand(p1, 'corpseCombustion');

      expect(card.canPlay()).toBe(false);
      await addDummy(session, p2, LEFT, 0);
      expect(card.canPlay()).toBe(true);
    });
  });

  describe('Incinera', () => {
    const engage = async (session: TestSession) => {
      const incinera = await session.addMinionToBoard(p1, 'incinera', 'base', 0);
      await giveInitiativeTo(session, p1);
      await session.move(p1, incinera.id, LEFT, 0);
      return incinera;
    };

    it('splits the Burn of the enemies here as damage among them', async () => {
      const session = await start();
      const burning = await addDummy(session, p2, LEFT, 0);
      const other = await addDummy(session, p2, LEFT, 1);
      const elsewhere = await addDummy(session, p2, RIGHT, 0);
      await burn(session, burning, 5);
      await burn(session, elsewhere, 3);

      const incinera = await engage(session);

      expect(damageTaken(burning) + damageTaken(other)).toBe(5);
      expect(damageTaken(elsewhere)).toBe(0);
      expect(damageTaken(incinera)).toBe(0);
      expect(getBurn(burning)).toBe(5);
    });

    it('makes a lone burning enemy damage itself', async () => {
      const session = await start();
      const burning = await addDummy(session, p2, LEFT, 0);
      await burn(session, burning, 3);

      await engage(session);

      expect(damageTaken(burning)).toBe(3);
    });

    it('counts the Burn of an enemy destroyed by another one', async () => {
      const session = await start();
      // 1 hp each: the first Burn destroys one of them at random, the second one the other
      const fragile = [
        await session.addMinionToBoard(p2, filler.id, LEFT, 0),
        await session.addMinionToBoard(p2, filler.id, LEFT, 1)
      ];
      for (const enemy of fragile) await burn(session, enemy, 1);

      await engage(session);

      expect(fragile.some(enemy => enemy.isOnBoard)).toBe(false);
    });

    it('does nothing without Burn', async () => {
      const session = await start();
      const enemy = await addDummy(session, p2, LEFT, 0);

      await engage(session);

      expect(damageTaken(enemy)).toBe(0);
    });
  });

  describe('Zephyr', () => {
    const getStats = ({ commandment, atk, maxHp }: MinionCard) => [
      commandment,
      atk,
      maxHp
    ];

    it.each([
      ['an enemy', p2],
      ['an ally', p1]
    ])('is empowered when %s with Burn scores', async (_label, scorer) => {
      const session = await start();
      const zephyr = await session.addMinionToBoard(p1, 'zephyr', 'base', 0);
      const minion = await addDummy(session, scorer, LEFT, 0);
      await burn(session, minion, 1);
      const [cmd, atk, hp] = getStats(zephyr);
      await giveInitiativeTo(session, scorer);

      await score(session, minion);

      expect(zephyr.modifiers.has(EmpoweredModifier)).toBe(true);
      expect(getStats(zephyr)).toEqual([cmd + 1, atk + 1, hp + 1]);
    });

    it('is not empowered when a minion without Burn scores', async () => {
      const session = await start();
      const zephyr = await session.addMinionToBoard(p1, 'zephyr', 'base', 0);
      const minion = await addDummy(session, p2, LEFT, 0);
      const stats = getStats(zephyr);
      await giveInitiativeTo(session, p2);

      await score(session, minion);

      expect(zephyr.modifiers.has(EmpoweredModifier)).toBe(false);
      expect(getStats(zephyr)).toEqual(stats);
    });

    it('stays empowered when moving on the board, but not after leaving it', async () => {
      const session = await start();
      const zephyr = await session.addMinionToBoard(p1, 'zephyr', 'base', 0);
      await zephyr.modifiers.add(new EmpoweredModifier(session.game, zephyr));

      await zephyr.move(LEFT, 0);
      expect(zephyr.modifiers.has(EmpoweredModifier)).toBe(true);

      await zephyr.addToHand();
      expect(zephyr.modifiers.has(EmpoweredModifier)).toBe(false);
    });

    it('reserves a card at the end of every turn, only while empowered', async () => {
      const session = await start();
      const zephyr = await session.addMinionToBoard(p1, 'zephyr', 'base', 0);
      const reserve = vi.spyOn(session.player1.cardManager, 'drawIntoReserve');

      await startNextTurn(session);
      expect(reserve).not.toHaveBeenCalled();

      await zephyr.modifiers.add(new EmpoweredModifier(session.game, zephyr));
      const handSize = session.getCardsInHand(p1).length;
      await startNextTurn(session);
      await startNextTurn(session);

      expect(reserve).toHaveBeenCalledTimes(2);
      expect(session.getCardsInHand(p1)).toHaveLength(handSize + 2);
    });
  });
});
