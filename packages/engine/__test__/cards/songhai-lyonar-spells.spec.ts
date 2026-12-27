import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardSpace } from '../../src/board/board-space.entity';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { FleetingModifier } from '../../src/modifier/modifiers/fleeting.modifier';
import { ShieldModifier } from '../../src/modifier/modifiers/shield.modifier';
import { VigilantModifier } from '../../src/modifier/modifiers/vigilant.modifier';
import { VulnerableModifier } from '../../src/modifier/modifiers/vulnerable.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Battlefield = typeof LEFT | typeof RIGHT;

const makeMinion = (id: string, atk: number, maxHp: number): MinionBlueprint => ({
  ...makeTestMinion({ id, manaSupply: 2, maxHp }),
  atk,
  commandment: 1
});

const filler = makeMinion('test-filler', 2, 4);
const weak = makeMinion('test-weak', 1, 2);
const tank = makeMinion('test-tank', 1, 8);
const rich = { ...makeMinion('test-rich', 2, 4), manaSupply: 3 };

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Songhai and Lyonar spells', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async (config: { SHOULD_PAY_MANA?: boolean } = {}) => {
    const session = await TestSession.builder()
      .withBlueprints(filler, weak, tank, rich)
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
  ) => session.addMinionToBoard(playerId, blueprintId, zone, index);

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const isCard = (target: AnyCard | BoardSpace): target is AnyCard =>
    'blueprint' in target;

  const select = async (session: TestSession, target: AnyCard | BoardSpace) => {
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
        ? { type: 'selectCardOnBoard', payload: { playerId: p1, cardId: target.id } }
        : { type: 'selectSpaceOnBoard', payload: { playerId: p1, id: target.id } }
    );
  };

  const cast = async (
    session: TestSession,
    blueprintId: string,
    ...targets: Array<AnyCard | BoardSpace>
  ) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, spell.id);
    for (const target of targets) await select(session, target);
    await playing;
    expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
  };

  const canPlay = async (session: TestSession, blueprintId: string) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    const result = spell.blueprint.canPlay(session.game, spell);
    await spell.sendToBanishPile();
    return result;
  };

  const evaluatePlay = async (session: TestSession, blueprintId: string) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    const value = spell.blueprint.aiHints.shouldPlay(session.game, spell);
    await spell.sendToBanishPile();
    return value;
  };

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

  const battlefield = (session: TestSession, playerId: TestPlayerId, zone: Battlefield) =>
    session.getPlayer(playerId).boardSide[
      zone === LEFT ? 'leftBattlefield' : 'rightBattlefield'
    ];

  const influence = (session: TestSession, playerId: TestPlayerId, zone: Battlefield) =>
    battlefield(session, playerId, zone).commandmentScore;

  const setInfluence = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: Battlefield,
    amount: number
  ) => battlefield(session, playerId, zone).setScore(amount);

  const space = (session: TestSession, zone: Battlefield) =>
    session.getBoardSpace(p1, zone, 0);

  const reserveSize = (session: TestSession) => session.getCardsInReserve(p1).length;

  const damageTaken = (minion: MinionCard) => minion.maxHp - minion.remainingHp;

  describe('Crimson Coil', () => {
    it('deals 1 damage, plus 1 for each time an ally moved this turn', async () => {
      const session = await start();
      const ally = await add(session, p1, 'base', 0);
      const enemyMover = await add(session, p2, 'base', 0);
      const enemy = await add(session, p2, LEFT, 0, tank.id);

      await cast(session, 'crimson-coil', enemy);
      expect(damageTaken(enemy)).toBe(1);

      await ally.moveToSpace(session.getBoardSpace(p1, LEFT, 0));
      await ally.moveToSpace(session.getBoardSpace(p1, 'base', 0));
      await enemyMover.moveToSpace(session.getBoardSpace(p2, RIGHT, 0));
      await cast(session, 'crimson-coil', enemy);
      expect(damageTaken(enemy)).toBe(1 + 3);

      await nextTurn(session);
      await cast(session, 'crimson-coil', enemy);
      expect(damageTaken(enemy)).toBe(1 + 3 + 1);
    });

    it('does not count the moves of the end of the previous turn', async () => {
      const session = await start();
      const ally = await add(session, p1, 'base', 0);
      const enemy = await add(session, p2, LEFT, 0, tank.id);
      session.game.once('turn_end', () =>
        ally.moveToSpace(session.getBoardSpace(p1, LEFT, 0))
      );
      await nextTurn(session);
      expect(ally.location).toBe(LEFT);

      await cast(session, 'crimson-coil', enemy);
      expect(damageTaken(enemy)).toBe(1);
    });
  });

  describe('Twilight Reiki', () => {
    it('recalls all minions at the battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemies = [await add(session, p2, LEFT, 0), await add(session, p2, LEFT, 1)];
      const elsewhere = await add(session, p2, RIGHT, 0);

      await cast(session, 'twilight-reiki', space(session, LEFT));
      expect(session.getCardsInHand(p1).some(card => card.equals(ally))).toBe(true);
      for (const enemy of enemies) {
        expect(session.getCardsInHand(p2).some(card => card.equals(enemy))).toBe(true);
      }
      expect(elsewhere.location).toBe(RIGHT);
    });

    it('leaves the minions without room in the hand of their owner', async () => {
      const session = await start();
      const enemies = [await add(session, p2, LEFT, 0), await add(session, p2, LEFT, 1)];
      while (session.getCardsInHand(p2).length < 9) {
        await session.addCardToHand(p2, filler.id);
      }
      await cast(session, 'twilight-reiki', space(session, LEFT));
      expect(enemies.map(enemy => enemy.location)).toEqual(['hand', LEFT]);
      expect(await canPlay(session, 'twilight-reiki')).toBe(false);
    });

    it('is worth it for the AI against enemies, not allies', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, tank.id);
      expect(await evaluatePlay(session, 'twilight-reiki')).toBeLessThanOrEqual(0);
      await add(session, p2, RIGHT, 0);
      await add(session, p2, RIGHT, 1);
      expect(await evaluatePlay(session, 'twilight-reiki')).toBeGreaterThan(0);
    });
  });

  describe('Gotatsu', () => {
    it('deals 1 damage and draws a card', async () => {
      const session = await start();
      const minion = await add(session, p2, LEFT, 0);
      const handSize = session.getCardsInHand(p1).length;
      await cast(session, 'gotatsu', minion);
      expect(damageTaken(minion)).toBe(1);
      expect(session.getCardsInHand(p1)).toHaveLength(handSize + 1);
      expect(reserveSize(session)).toBe(0);
    });

    it('is worth the card to the AI whether the target is exhausted or not', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, tank.id);
      const ready = await evaluatePlay(session, 'gotatsu');
      await enemy.exhaust();
      const exhausted = await evaluatePlay(session, 'gotatsu');
      // only the damage is worth less
      expect(ready).toBeGreaterThan(exhausted);
      expect(exhausted).toBeGreaterThan(0);
    });
  });

  describe('Joseki', () => {
    const castJoseki = async (
      session: TestSession,
      { mana, chosen }: { mana: number; chosen: AnyCard[] }
    ) => {
      const spell = await session.addCardToHand<SpellCard>(p1, 'joseki');
      await giveInitiativeTo(session, p1);
      session.player1.manaManager.set(mana);
      const playing = session.declarePlay(p1, spell.id);
      await select(session, space(session, LEFT));
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(INTERACTION_STATES.CHOOSING_CARDS)
      );
      const { ctx } = session.interaction as any;
      const { minChoiceCount, maxChoiceCount } = ctx.options.players[p1];
      const choices: AnyCard[] = ctx
        .getChoices(session.player1)
        .map((choice: { card: AnyCard }) => choice.card);
      expect(choices.some(choice => choice.equals(spell))).toBe(false);
      await session.dispatch({
        type: 'chooseCards',
        payload: { playerId: p1, indices: chosen.map(card => choices.indexOf(card)) }
      });
      await playing;
      expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      return [minChoiceCount, maxChoiceCount];
    };

    it('puts exactly one card away', async () => {
      const session = await start({ SHOULD_PAY_MANA: true });
      const card = await session.addCardToHand(p1, rich.id);
      expect(await castJoseki(session, { mana: 4, chosen: [card] })).toEqual([1, 1]);
      expect(card.location).toBe(CARD_LOCATIONS.RESERVE);
      expect(session.player1.mana).toBe(2);
    });

    it('puts up to 2 cards away with 5 mana, for a bigger hand next turn', async () => {
      const session = await start({ SHOULD_PAY_MANA: true });
      const cards = [
        await session.addCardToHand(p1, rich.id),
        await session.addCardToHand(p1, rich.id)
      ];
      expect(await castJoseki(session, { mana: 6, chosen: cards })).toEqual([0, 2]);
      expect(session.player1.mana).toBe(1);
      expect(cards.map(card => card.location)).toEqual(['reserve', 'reserve']);

      await nextTurn(session);
      expect(cards.map(card => card.location)).toEqual(['hand', 'hand']);
      expect(session.getCardsInHand(p1)).toHaveLength(5 + 2);
    });

    it('can put away a single card, or none, once enhanced', async () => {
      const session = await start();
      const card = await session.addCardToHand(p1, rich.id);
      await castJoseki(session, { mana: 5, chosen: [] });
      expect(card.location).toBe(CARD_LOCATIONS.HAND);
      await castJoseki(session, { mana: 5, chosen: [card] });
      expect(card.location).toBe(CARD_LOCATIONS.RESERVE);
    });

    it('saves a Fleeting card', async () => {
      const session = await start();
      const card = await session.addCardToHand(p1, rich.id);
      await card.modifiers.add(new FleetingModifier(session.game, card));
      await castJoseki(session, { mana: 2, chosen: [card] });
      await nextTurn(session);
      expect(card.location).toBe(CARD_LOCATIONS.HAND);
      await nextTurn(session);
      expect(card.location).toBe(CARD_LOCATIONS.HAND);
    });
  });

  describe('Substitution', () => {
    it('exhausts an ally to ready another one', async () => {
      const session = await start();
      const ready = await add(session, p1, 'base', 0, weak.id);
      const exhausted = await add(session, p1, LEFT, 0);
      expect(await canPlay(session, 'substitution')).toBe(false);
      await exhausted.exhaust();

      await cast(session, 'substitution', ready, exhausted);
      expect(ready.isExhausted).toBe(true);
      expect(exhausted.isExhausted).toBe(false);
    });

    it('is worth it for the AI only when the readied ally is the better one', async () => {
      const session = await start();
      const big = await add(session, p1, LEFT, 0, tank.id);
      const small = await add(session, p1, LEFT, 1, weak.id);
      await big.exhaust();
      expect(await evaluatePlay(session, 'substitution')).toBeGreaterThan(0);
      await big.wakeUp();
      await small.exhaust();
      expect(await evaluatePlay(session, 'substitution')).toBeLessThan(0);
    });
  });

  describe('Spiral Technique', () => {
    it('gives the excess damage as influence there', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const other = await add(session, p2, LEFT, 1);

      await cast(session, 'spiral-technique', enemy);
      expect(enemy.isAlive).toBe(false);
      expect(damageTaken(other)).toBe(0);
      expect(influence(session, p1, LEFT)).toBe(2);
      expect(influence(session, p1, RIGHT)).toBe(0);
      expect(influence(session, p2, LEFT)).toBe(0);
    });

    it('counts the damage the minion takes', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await enemy.modifiers.add(
        new VulnerableModifier(session.game, enemy, { amount: 1 })
      );
      await cast(session, 'spiral-technique', enemy);
      expect(influence(session, p1, LEFT)).toBe(3);
    });

    it('gives nothing when the minion survives', async () => {
      const session = await start();
      const shielded = await add(session, p2, LEFT, 0, weak.id);
      const big = await add(session, p2, LEFT, 1, tank.id);
      await shielded.modifiers.add(new ShieldModifier(session.game, shielded));
      await cast(session, 'spiral-technique', shielded);
      await cast(session, 'spiral-technique', big);
      expect([shielded.isAlive, big.isAlive]).toEqual([true, true]);
      expect(influence(session, p1, LEFT)).toBe(0);
    });

    it('is worth more to the AI when the influence decides the battlefield', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await enemy.exhaust();
      setInfluence(session, p1, LEFT, 9);
      const secured = await evaluatePlay(session, 'spiral-technique');
      setInfluence(session, p1, LEFT, 0);
      setInfluence(session, p2, LEFT, 1);
      expect(await evaluatePlay(session, 'spiral-technique')).toBeGreaterThan(secured);
    });
  });

  describe('Magnetize', () => {
    it('moves up to 2 influence to the other battlefield', async () => {
      const session = await start();
      expect(await canPlay(session, 'magnetize')).toBe(false);
      setInfluence(session, p1, LEFT, 3);
      setInfluence(session, p2, LEFT, 2);

      await cast(session, 'magnetize', space(session, LEFT));
      expect(influence(session, p1, LEFT)).toBe(1);
      expect(influence(session, p1, RIGHT)).toBe(2);
      expect(influence(session, p2, LEFT)).toBe(2);

      await cast(session, 'magnetize', space(session, LEFT));
      expect(influence(session, p1, LEFT)).toBe(0);
      expect(influence(session, p1, RIGHT)).toBe(3);
    });

    it('is worth it for the AI to spend a spare lead, not to give up a battlefield', async () => {
      const session = await start();
      setInfluence(session, p1, LEFT, 6);
      setInfluence(session, p2, RIGHT, 1);
      expect(await evaluatePlay(session, 'magnetize')).toBeGreaterThan(0);

      setInfluence(session, p1, LEFT, 3);
      setInfluence(session, p2, LEFT, 2);
      setInfluence(session, p2, RIGHT, 9);
      // worth no more than passing: never played
      expect(await evaluatePlay(session, 'magnetize')).toBe(0);
    });
  });

  describe('Sunstrike', () => {
    it("deals damage equal to its player's influence there", async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, tank.id);
      setInfluence(session, p2, LEFT, 7);
      setInfluence(session, p1, RIGHT, 6);
      expect(await canPlay(session, 'sunstrike')).toBe(false);

      setInfluence(session, p1, LEFT, 3);
      await cast(session, 'sunstrike', enemy);
      expect(damageTaken(enemy)).toBe(3);
      expect(influence(session, p1, LEFT)).toBe(3);
    });
  });

  describe('Trinity Oath', () => {
    const startWithAllies = async (config: Parameters<typeof start>[0] = {}) => {
      const session = await start(config);
      await add(session, p1, LEFT, 0);
      await add(session, p1, LEFT, 1);
      await add(session, p1, RIGHT, 0);
      return session;
    };

    it('draws a card for each ally there', async () => {
      const session = await startWithAllies();
      session.player1.manaManager.set(5);
      const handSize = session.getCardsInHand(p1).length;
      await cast(session, 'trinity-oath', space(session, LEFT));
      expect(session.getCardsInHand(p1)).toHaveLength(handSize + 2);
      expect(reserveSize(session)).toBe(0);
    });

    it('reserves them instead with 6 mana, and costs 6', async () => {
      const session = await startWithAllies({ SHOULD_PAY_MANA: true });
      session.player1.manaManager.set(7);
      const handSize = session.getCardsInHand(p1).length;
      await cast(session, 'trinity-oath', space(session, LEFT));
      expect(session.getCardsInHand(p1)).toHaveLength(handSize);
      expect(reserveSize(session)).toBe(2);
      expect(session.player1.mana).toBe(1);
    });

    it('does not draw past a full hand', async () => {
      const session = await startWithAllies();
      session.player1.manaManager.set(3);
      while (session.getCardsInHand(p1).length < 9) {
        await session.addCardToHand(p1, filler.id);
      }
      const lowMana = await evaluatePlay(session, 'trinity-oath');
      session.player1.manaManager.set(6);
      expect(await evaluatePlay(session, 'trinity-oath')).toBe(2 * lowMana);

      session.player1.manaManager.set(3);
      await cast(session, 'trinity-oath', space(session, LEFT));
      expect(session.getCardsInHand(p1)).toHaveLength(10);
    });
  });

  describe('Lasting Judgment', () => {
    it('keeps the lead for the next turn only, up to 3', async () => {
      const session = await start();
      await cast(session, 'lasting-judgment', space(session, LEFT));
      setInfluence(session, p1, LEFT, 6);
      setInfluence(session, p2, LEFT, 1);
      setInfluence(session, p1, RIGHT, 6);

      await nextTurn(session);
      expect(session.player1.victoryPoints).toBe(2);
      expect(influence(session, p1, LEFT)).toBe(3);
      expect(influence(session, p2, LEFT)).toBe(0);
      expect(influence(session, p1, RIGHT)).toBe(0);

      await nextTurn(session);
      expect(influence(session, p1, LEFT)).toBe(0);
    });

    it('keeps a smaller lead as it is, and adds up', async () => {
      const session = await start();
      await cast(session, 'lasting-judgment', space(session, RIGHT));
      await cast(session, 'lasting-judgment', space(session, RIGHT));
      setInfluence(session, p1, RIGHT, 4);
      setInfluence(session, p2, RIGHT, 2);
      await nextTurn(session);
      expect(influence(session, p1, RIGHT)).toBe(2 + 2);
    });

    it('keeps nothing when the battlefield is not won', async () => {
      const session = await start();
      await cast(session, 'lasting-judgment', space(session, LEFT));
      setInfluence(session, p2, LEFT, 4);
      await nextTurn(session);
      expect(influence(session, p1, LEFT)).toBe(0);
      expect(influence(session, p2, LEFT)).toBe(0);
    });
  });

  describe('Divine Bond', () => {
    const statsOf = (minion: MinionCard) => [
      minion.commandment,
      minion.atk,
      minion.maxHp
    ];
    const isVigilant = (minion: MinionCard) => minion.modifiers.has(VigilantModifier);

    const startBonded = async (zone: 'base' | Battlefield = LEFT) => {
      const session = await start();
      const ally = await add(session, p1, zone, 0);
      const other = await add(session, p1, zone, 1);
      await cast(session, 'divine-bond', ally, other);
      return { session, ally, other };
    };

    const expectBonded = (...minions: MinionCard[]) => {
      expect(minions.map(statsOf)).toEqual(minions.map(() => [2, 3, 5]));
      expect(minions.map(isVigilant)).toEqual(minions.map(() => true));
    };

    const expectNotBonded = (...minions: MinionCard[]) => {
      expect(minions.map(statsOf)).toEqual(minions.map(() => [1, 2, 4]));
      expect(minions.map(isVigilant)).toEqual(minions.map(() => false));
    };

    it('gives both minions +1/+1/+1 and Vigilant, turn after turn', async () => {
      const { session, ally, other } = await startBonded();
      expectBonded(ally, other);
      await nextTurn(session);
      expectBonded(ally, other);
    });

    it('needs two allies next to each other, in the base or at a battlefield', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0);
      await add(session, p1, LEFT, 2);
      await add(session, p1, 'base', 0);
      expect(await canPlay(session, 'divine-bond')).toBe(false);
      await add(session, p1, 'base', 1);
      expect(await canPlay(session, 'divine-bond')).toBe(true);
    });

    it('ends for good once they are separated', async () => {
      const { session, ally, other } = await startBonded('base');
      await ally.moveToSpace(session.getBoardSpace(p1, LEFT, 0));
      expectNotBonded(ally, other);
      await other.moveToSpace(session.getBoardSpace(p1, LEFT, 1));
      expectNotBonded(ally, other);
    });

    it('stays when they swap positions', async () => {
      const { session, ally, other } = await startBonded();
      await session.player1.boardSide.swapMinionPositions(ally, other);
      expect(ally.position?.index).toBe(1);
      expectBonded(ally, other);
    });

    it('is lost by both when one leaves the board', async () => {
      const { ally, other } = await startBonded();
      await ally.addToHand();
      expectNotBonded(ally, other);
    });

    it('is lost by the survivor when the other is destroyed, which can destroy it too', async () => {
      const { ally, other } = await startBonded();
      await other.takeDamage(other, new AbilityDamage(4));
      expect(other.isAlive).toBe(true);
      await ally.destroy(ally);
      expect(other.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('is lost when the opponent takes control of one of them', async () => {
      const { session, ally, other } = await startBonded();
      const spell = await session.addCardToHand<SpellCard>(p2, 'dominateWill');
      await spell.blueprint.onPlay(session.game, spell, {
        cards: [ally],
        spaces: [],
        effect: null
      });
      expectNotBonded(ally, other);
    });

    it('adds up, each bond lasting as long as its own pair', async () => {
      const { session, ally, other } = await startBonded();
      const third = await add(session, p1, LEFT, 2);
      await cast(session, 'divine-bond', other, third);
      expect(statsOf(other)).toEqual([3, 4, 6]);
      await ally.addToHand();
      expectBonded(other, third);
    });

    it('is only worth it for the AI at a battlefield', async () => {
      const session = await start();
      await add(session, p1, 'base', 0);
      await add(session, p1, 'base', 1);
      expect(await evaluatePlay(session, 'divine-bond')).toBe(0);
      await add(session, p1, LEFT, 0);
      await add(session, p1, LEFT, 1);
      expect(await evaluatePlay(session, 'divine-bond')).toBeGreaterThan(0);
    });
  });

  describe('Beam Shock', () => {
    const score = async (session: TestSession, minion: MinionCard) => {
      await giveInitiativeTo(session, p2);
      await session.dispatch({
        type: 'score',
        payload: { playerId: p2, minionId: minion.id }
      });
    };

    const attack = async (
      session: TestSession,
      attacker: MinionCard,
      target: MinionCard
    ) => {
      await giveInitiativeTo(session, p2);
      await session.dispatch({
        type: 'declareAttack',
        payload: { playerId: p2, attackerId: attacker.id, targetId: target.id }
      });
    };

    it('gives influence there when the enemy scores', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'beam-shock', enemy);
      expect(influence(session, p1, LEFT)).toBe(0);

      await score(session, enemy);
      expect(influence(session, p1, LEFT)).toBe(1);
      expect(influence(session, p1, RIGHT)).toBe(0);
      expect(influence(session, p2, LEFT)).toBe(1);
    });

    it('gives influence each time the enemy attacks, even if it dies', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, tank.id);
      const enemy = await add(session, p2, LEFT, 0, weak.id);
      await cast(session, 'beam-shock', enemy);

      await attack(session, enemy, ally);
      expect(influence(session, p1, LEFT)).toBe(1);
      await enemy.wakeUp();
      await attack(session, enemy, ally);
      expect(influence(session, p1, LEFT)).toBe(2);
      expect(enemy.isAlive).toBe(false);
    });

    it('follows the enemy to another battlefield', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'beam-shock', enemy);
      await enemy.moveToSpace(session.getBoardSpace(p2, RIGHT, 0));

      await score(session, enemy);
      expect(influence(session, p1, LEFT)).toBe(0);
      expect(influence(session, p1, RIGHT)).toBe(1);
    });

    it('adds up, and only concerns the chosen enemy', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const other = await add(session, p2, LEFT, 1);
      await cast(session, 'beam-shock', enemy);
      await cast(session, 'beam-shock', enemy);

      await score(session, other);
      expect(influence(session, p1, LEFT)).toBe(0);
      await score(session, enemy);
      expect(influence(session, p1, LEFT)).toBe(2);
    });

    it('ends with the turn', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'beam-shock', enemy);
      expect(enemy.modifiers.has('beam-shock')).toBe(true);
      await nextTurn(session);
      expect(enemy.modifiers.has('beam-shock')).toBe(false);

      const before = influence(session, p1, LEFT);
      await score(session, enemy);
      expect(influence(session, p1, LEFT)).toBe(before);
    });

    it('is only worth it for the AI on an enemy that can still act', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'beam-shock')).toBeGreaterThan(0);
      await enemy.exhaust();
      expect(await evaluatePlay(session, 'beam-shock')).toBeLessThanOrEqual(0);
    });
  });
});
