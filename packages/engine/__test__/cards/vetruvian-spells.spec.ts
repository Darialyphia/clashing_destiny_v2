import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardSpace } from '../../src/board/board-space.entity';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { FACTION_IDS } from '../../src/card/factions/factions';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { BurnModifier } from '../../src/modifier/modifiers/burn.modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Battlefield = typeof LEFT | typeof RIGHT;

const DERVISH = 'wind-dervish';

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

describe('Vetruvian spells', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async (deckSize = 20) => {
    const session = await TestSession.builder()
      .withBlueprints(filler, giant)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, deckSize))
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
  ) => session.addMinionToBoard(playerId, blueprintId, zone, index);

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const isCard = (target: AnyCard | BoardSpace): target is AnyCard =>
    'blueprint' in target;

  const play = async (
    session: TestSession,
    card: AnyCard,
    target: AnyCard | BoardSpace,
    playerId: TestPlayerId = p1
  ) => {
    await giveInitiativeTo(session, playerId);
    const playing = session.declarePlay(playerId, card.id);
    await vi.waitFor(() => {
      expect(session.interaction.state).toBe(
        isCard(target)
          ? INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
          : INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
      );
      expect(session.game.inputSystem.isPaused).toBe(true);
    });
    await session.dispatch(
      isCard(target)
        ? { type: 'selectCardOnBoard', payload: { playerId, cardId: target.id } }
        : { type: 'selectSpaceOnBoard', payload: { playerId, id: target.id } }
    );
    await playing;
  };

  const cast = async (
    session: TestSession,
    blueprintId: string,
    target: AnyCard | BoardSpace = session.getBoardSpace(p1, LEFT, 0)
  ) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    await play(session, spell, target);
    expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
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

  const score = async (session: TestSession, minion: MinionCard) => {
    await giveInitiativeTo(session, minion.player.id as TestPlayerId);
    await session.dispatch({
      type: 'score',
      payload: { playerId: minion.player.id, minionId: minion.id }
    });
  };

  const cardAt = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: Battlefield,
    index: number
  ) => session.getBoardSpace(playerId, zone, index).card as MinionCard | null;

  const dervishes = (session: TestSession, playerId: TestPlayerId = p1) =>
    session.getPlayer(playerId).minions.filter(minion => minion.blueprintId === DERVISH);

  describe('Accumulonimbus', () => {
    it('summons a ready Dervish, then one after each card its player plays', async () => {
      const session = await start();
      await cast(session, 'accumulonimbus');
      expect(dervishes(session)).toHaveLength(1);
      expect(dervishes(session)[0].isExhausted).toBe(false);
      expect(dervishes(session)[0].location).toBe('base');

      await play(
        session,
        await session.addCardToHand(p1, filler.id),
        session.getBoardSpace(p1, 'base', 5)
      );
      expect(dervishes(session)).toHaveLength(2);

      await play(
        session,
        await session.addCardToHand(p2, filler.id),
        session.getBoardSpace(p2, 'base', 0),
        p2
      );
      expect(dervishes(session)).toHaveLength(2);
      expect(dervishes(session, p2)).toHaveLength(0);
    });

    it('adds up, stops when the base is full, and ends with the turn', async () => {
      const session = await start();
      await cast(session, 'accumulonimbus');
      // its own Dervish, and the one of the first storm
      await cast(session, 'accumulonimbus');
      expect(dervishes(session)).toHaveLength(3);
      await cast(session, 'inner-oasis');
      expect(dervishes(session)).toHaveLength(5);
      await cast(session, 'inner-oasis');
      expect(dervishes(session)).toHaveLength(6);

      await nextTurn(session);
      await cast(session, 'inner-oasis');
      expect(dervishes(session)).toHaveLength(0);
    });

    it('is worth more to the AI with cards to play after it', async () => {
      const session = await start();
      const few = session.getPlayer(p1).cardManager.hand.slice();
      const withFollowUps = await evaluatePlay(session, 'accumulonimbus');
      for (const card of few) await card.sendToBanishPile();
      const alone = await evaluatePlay(session, 'accumulonimbus');
      expect(alone).toBeGreaterThan(0);
      expect(withFollowUps).toBeGreaterThan(alone);
    });
  });

  describe('Burden of Knowledge', () => {
    const burnOf = (minion: MinionCard) =>
      minion.modifiers.get(BurnModifier)?.stacks ?? 0;

    it('gives +1/+0/+0, for each one of them, until the minion leaves the board', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const stats = () => [enemy.commandment, enemy.atk, enemy.maxHp];
      const [cmd, atk, hp] = stats();

      await cast(session, 'burden-of-knowledge', enemy);
      expect(stats()).toEqual([cmd + 1, atk, hp]);
      await nextTurn(session);
      expect(stats()).toEqual([cmd + 1, atk, hp]);
      await cast(session, 'burden-of-knowledge', enemy);
      expect(stats()).toEqual([cmd + 2, atk, hp]);

      await enemy.addToHand();
      expect(stats()).toEqual([cmd, atk, hp]);
    });

    it("follows the hand of the minion's owner", async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const { hand } = session.getPlayer(p2).cardManager;
      expect(hand).toHaveLength(5);

      await cast(session, 'burden-of-knowledge', enemy);
      expect(burnOf(enemy)).toBe(5);
      await session.addCardToHand(p2, filler.id);
      expect(burnOf(enemy)).toBe(6);

      while (hand.length) await hand[0].sendToBanishPile();
      expect(burnOf(enemy)).toBe(0);
      expect(enemy.modifiers.has(BurnModifier)).toBe(false);

      await nextTurn(session);
      expect(hand).toHaveLength(5);
      expect(burnOf(enemy)).toBe(5);
    });

    it('adds up with other Burn, and with itself', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'blindscorch', enemy);
      await cast(session, 'burden-of-knowledge', enemy);
      expect(burnOf(enemy)).toBe(1 + 5);
      await cast(session, 'burden-of-knowledge', enemy);
      expect(burnOf(enemy)).toBe(1 + 10);

      const { hand } = session.getPlayer(p2).cardManager;
      while (hand.length) await hand[0].sendToBanishPile();
      expect(burnOf(enemy)).toBe(1);
    });

    it('stays equal to the hand at the start of the turn, while other Burn goes down', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const { hand } = session.getPlayer(p2).cardManager;
      await cast(session, 'blindscorch', enemy);
      await cast(session, 'burden-of-knowledge', enemy);
      expect(burnOf(enemy)).toBe(1 + hand.length);

      await nextTurn(session);
      expect(burnOf(enemy)).toBe(hand.length);
      await nextTurn(session);
      expect(burnOf(enemy)).toBe(hand.length);

      while (hand.length) await hand[0].sendToBanishPile();
      expect(burnOf(enemy)).toBe(0);
    });

    it('makes its owner pay for the cards still in hand to score', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'burden-of-knowledge', enemy);
      const player = session.getPlayer(p2);
      expect(player.mana).toBe(10);
      await player.cardManager.hand[0].sendToBanishPile();
      await score(session, enemy);
      expect(player.mana).toBe(10 - 4);
    });

    it('is gone once the minion is recalled', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'burden-of-knowledge', enemy);
      await enemy.addToHand();
      await session.addCardToHand(p2, filler.id);
      expect(enemy.modifiers.list).toHaveLength(0);
    });
  });

  describe('Divine Spark', () => {
    const statsOf = (minion: MinionCard) => [
      minion.commandment,
      minion.atk,
      minion.maxHp
    ];

    it('gives as much as the cards in the Reserve, and keeps it once they are gone', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await session.addCardToReserve(p1, filler.id);
      await session.addCardToReserve(p1, filler.id);
      await session.addCardToReserve(p2, filler.id);
      await cast(session, 'divine-spark', ally);
      expect(statsOf(ally)).toEqual([3, 4, 6]);

      await session.addCardToReserve(p1, filler.id);
      expect(statsOf(ally)).toEqual([3, 4, 6]);
      await nextTurn(session);
      expect(session.getCardsInReserve(p1)).toHaveLength(0);
      expect(statsOf(ally)).toEqual([3, 4, 6]);
    });

    it('adds up, each one with its own X', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await session.addCardToReserve(p1, filler.id);
      await cast(session, 'divine-spark', ally);
      await session.addCardToReserve(p1, filler.id);
      await cast(session, 'divine-spark', ally);
      expect(statsOf(ally)).toEqual([4, 5, 7]);
    });

    it('needs an ally and a card in the Reserve', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0);
      await session.addCardToReserve(p2, filler.id);
      await add(session, p1, LEFT, 0);
      expect(await canPlay(session, 'divine-spark')).toBe(false);
      await session.addCardToReserve(p1, filler.id);
      expect(await canPlay(session, 'divine-spark')).toBe(true);
      const value = await evaluatePlay(session, 'divine-spark');
      expect(value).toBeGreaterThan(0);
      await session.addCardToReserve(p1, filler.id);
      expect(await evaluatePlay(session, 'divine-spark')).toBeGreaterThan(value);
    });
  });

  describe('Entropic Decay', () => {
    const effectsAt = (session: TestSession, zone: Battlefield) =>
      [session.player1, session.player2]
        .map(({ boardSide }) =>
          zone === LEFT
            ? boardSide.leftBattlefield.locationCard
            : boardSide.rightBattlefield.locationCard
        )
        .flatMap(location => location?.modifiers.list ?? [])
        .filter(modifier => modifier.modifierType === 'entropic-decay');

    it('destroys the minions of both players that score there, once they have', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      const elsewhere = await add(session, p1, RIGHT, 0);
      await cast(session, 'entropicDecay');
      expect(effectsAt(session, LEFT)).toHaveLength(1);
      expect(effectsAt(session, RIGHT)).toHaveLength(0);

      await score(session, ally);
      expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(
        ally.commandment
      );
      await score(session, enemy);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      await score(session, elsewhere);
      expect(elsewhere.location).toBe(RIGHT);
    });

    it('ends with the turn', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await cast(session, 'entropicDecay');

      await nextTurn(session);
      expect(effectsAt(session, LEFT)).toHaveLength(0);
      expect(effectsAt(session, RIGHT)).toHaveLength(0);
      await score(session, ally);
      expect(ally.location).toBe(LEFT);
    });
  });

  describe('Equality Constraint', () => {
    const battlefields = (session: TestSession, playerId: TestPlayerId) => {
      const { leftBattlefield, rightBattlefield } = session.getPlayer(playerId).boardSide;
      return [leftBattlefield, rightBattlefield];
    };

    const setInfluence = (
      session: TestSession,
      playerId: TestPlayerId,
      ...scores: [left: number, right: number]
    ) => battlefields(session, playerId).forEach((b, i) => b.setScore(scores[i]));

    const influence = (session: TestSession, playerId: TestPlayerId) =>
      battlefields(session, playerId).map(b => b.commandmentScore);

    it("evens out each player's own influence", async () => {
      const session = await start();
      setInfluence(session, p1, 0, 4);
      setInfluence(session, p2, 6, 0);
      await cast(session, 'equality-constraint');
      expect(influence(session, p1)).toEqual([2, 2]);
      expect(influence(session, p2)).toEqual([3, 3]);
    });

    it('leaves the extra influence of an odd total where there was the most', async () => {
      const session = await start();
      setInfluence(session, p1, 5, 0);
      setInfluence(session, p2, 1, 6);
      await cast(session, 'equality-constraint');
      expect(influence(session, p1)).toEqual([3, 2]);
      expect(influence(session, p2)).toEqual([3, 4]);
    });

    it('cannot be played when it would change nothing', async () => {
      const session = await start();
      expect(await canPlay(session, 'equality-constraint')).toBe(false);
      setInfluence(session, p1, 2, 1);
      setInfluence(session, p2, 3, 3);
      expect(await canPlay(session, 'equality-constraint')).toBe(false);
      setInfluence(session, p2, 3, 1);
      expect(await canPlay(session, 'equality-constraint')).toBe(true);
    });

    it('is worth it for the AI when it wins battlefields, not when it loses them', async () => {
      const session = await start();
      // 1 battlefield each, then both
      setInfluence(session, p1, 8, 0);
      setInfluence(session, p2, 0, 3);
      expect(await evaluatePlay(session, 'equality-constraint')).toBeGreaterThan(0);
      setInfluence(session, p1, 0, 3);
      setInfluence(session, p2, 8, 0);
      expect(await evaluatePlay(session, 'equality-constraint')).toBeLessThan(0);
    });
  });

  describe('Inner Oasis', () => {
    it('gives 1 Supply to the whole Reserve, without adding to it', async () => {
      const session = await start();
      session.player1.manaManager.set(3);
      const reserved = [
        await session.addCardToReserve(p1, filler.id),
        await session.addCardToReserve(p1, filler.id)
      ];
      await cast(session, 'inner-oasis');
      expect(session.getCardsInReserve(p1)).toHaveLength(2);
      expect(reserved.map(card => card.manaSupply)).toEqual([3, 3]);

      await nextTurn(session);
      expect(reserved.map(card => card.location)).toEqual(['hand', 'hand']);
      expect(session.getPlayer(p1).mana).toBe(5 * 2 + 2 * 3);
    });

    it('costs 4 with 4 mana, and reserves a card that gets the Supply too', async () => {
      const session = await start();
      const costOf = () => probe(session, 'inner-oasis', spell => spell.manaCost);
      const reserved = await session.addCardToReserve(p1, filler.id);
      session.player1.manaManager.set(3);
      expect(await costOf()).toBe(2);
      const notEnhanced = await evaluatePlay(session, 'inner-oasis');
      session.player1.manaManager.set(4);
      expect(await costOf()).toBe(4);
      expect(await evaluatePlay(session, 'inner-oasis')).toBeGreaterThan(notEnhanced);

      const handSize = session.getCardsInHand(p1).length;
      const deckSize = session.player1.cardManager.remainingCardsInMainDeck;
      await cast(session, 'inner-oasis');
      expect(session.getCardsInHand(p1)).toHaveLength(handSize);
      expect(session.player1.cardManager.remainingCardsInMainDeck).toBe(deckSize - 1);
      const reserve = [...session.getCardsInReserve(p1)];
      expect(reserve).toHaveLength(2);
      expect(reserve).toContain(reserved);
      expect(reserve.map(card => card.manaSupply)).toEqual([3, 3]);
    });

    it('needs a card in the Reserve, or to reserve one', async () => {
      const session = await start();
      session.player1.manaManager.set(3);
      expect(await canPlay(session, 'inner-oasis')).toBe(false);
      session.player1.manaManager.set(4);
      expect(await canPlay(session, 'inner-oasis')).toBe(true);

      await session.player1.cardManager.mill(Infinity);
      expect(await canPlay(session, 'inner-oasis')).toBe(false);
      session.player1.manaManager.set(3);
      await session.addCardToReserve(p1, filler.id);
      expect(await canPlay(session, 'inner-oasis')).toBe(true);
    });
  });

  describe("Rasha's Curse", () => {
    it('summons a ready Dervish in front of the minion after it scores', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 1);
      await cast(session, 'rashas-curse', enemy);
      expect(dervishes(session)).toHaveLength(0);

      await score(session, enemy);
      const dervish = cardAt(session, p1, LEFT, 1);
      expect(dervish?.blueprintId).toBe(DERVISH);
      expect(dervish?.isExhausted).toBe(false);
      expect(dervish?.player.id).toBe(p1);
    });

    it('triggers after it attacks, every turn, but not when attacked', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, giant.id);
      const allies = [await add(session, p1, LEFT, 1), await add(session, p1, LEFT, 2)];
      await cast(session, 'rashas-curse', enemy);

      await session.game.combatSystem.attackFromEffect(allies[0], enemy);
      expect(dervishes(session)).toHaveLength(0);

      await session.game.combatSystem.attackFromEffect(enemy, allies[1]);
      expect(cardAt(session, p1, LEFT, 0)?.blueprintId).toBe(DERVISH);

      await nextTurn(session);
      expect(dervishes(session)).toHaveLength(0);
      await score(session, enemy);
      expect(dervishes(session)).toHaveLength(1);
    });

    it('does nothing without room in front of the minion, or if it dies', async () => {
      const session = await start();
      const blocked = await add(session, p2, LEFT, 0);
      const ally = await add(session, p1, LEFT, 0, giant.id);
      const doomed = await add(session, p2, LEFT, 1);
      await cast(session, 'rashas-curse', blocked);
      await cast(session, 'rashas-curse', doomed);
      await score(session, blocked);
      await session.game.combatSystem.attackFromEffect(doomed, ally);
      expect(doomed.isAlive).toBe(false);
      expect(dervishes(session)).toHaveLength(0);
    });

    it('makes the AI less eager to act with a cursed minion', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const evaluate = () =>
        session.game.aiEvaluation.evaluate('score', 50, {
          player: enemy.player,
          minion: enemy
        });
      expect(evaluate()).toBe(50);
      expect(await evaluatePlay(session, 'rashas-curse')).toBeGreaterThan(0);
      await cast(session, 'rashas-curse', enemy);
      expect(evaluate()).toBeLessThan(50);
      expect(await evaluatePlay(session, 'rashas-curse')).toBeLessThanOrEqual(0);
    });
  });

  it('are Vetruvian cards', async () => {
    const session = await start();
    for (const id of [
      'accumulonimbus',
      'burden-of-knowledge',
      'divine-spark',
      'equality-constraint',
      'inner-oasis',
      'rashas-curse'
    ]) {
      expect(await probe(session, id, spell => spell.factionId)).toBe(
        FACTION_IDS.VETRUVIAN
      );
    }
  });
});
