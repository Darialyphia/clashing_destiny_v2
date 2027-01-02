import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { getHatchling, layEgg } from '../../src/card/egg-utils';
import { youngSilithar } from '../../src/card/sets/core/minions/young-silithar';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { evaluateMinionThreatForAttack, hasOverwhelm } from '../../src/ai/evaluation';
import { DoubleAttackModifier } from '../../src/modifier/modifiers/double-attack.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Zone = 'base' | typeof LEFT | typeof RIGHT;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });
const weakling = makeTestMinion({ id: 'test-weakling', manaSupply: 2, maxHp: 1 });
const wall = makeTestMinion({ id: 'test-wall', manaSupply: 2, maxHp: 20 });
const brute = makeTestMinion({ id: 'test-brute', manaSupply: 2, atk: 3, maxHp: 20 });
const caster: MinionBlueprint = {
  ...makeTestMinion({ id: 'test-caster', manaSupply: 2, maxHp: 20 }),
  abilities: [
    {
      id: 'test-ability',
      description: '',
      label: '',
      canUse: () => true,
      getTargets: async () => ({
        cancelled: false,
        result: { cards: [], spaces: [], effect: null }
      }),
      manaCost: 0,
      shouldExhaust: true,
      onResolve: async () => {},
      aiHints: { shouldUse: () => 0 }
    }
  ]
};

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Magmar minions', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, weakling, wall, brute, caster)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  // minions placed straight on the board emit no event: the damage makes their effects turn on
  const add = async (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: Zone,
    index: number
  ) => {
    const minion = await session.addMinionToBoard(playerId, blueprintId, zone, index);
    await minion.takeDamage(minion, new AbilityDamage(0));
    return minion;
  };

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const waitForInteraction = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );

  const waitForTargeting = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.interaction.state).toBe(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD)
    );

  const play = async (
    session: TestSession,
    blueprintId: string,
    zone: Zone,
    index: number
  ) => {
    const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, card.id);
    await waitForInteraction(session);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, zone, index).id }
    });
    await playing;
    return card;
  };

  const select = (session: TestSession, card: AnyCard) =>
    session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: card.id }
    });

  const attack = async (
    session: TestSession,
    attacker: MinionCard,
    target: MinionCard
  ) => {
    const playerId = attacker.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.dispatch({
      type: 'declareAttack',
      payload: { playerId, attackerId: attacker.id, targetId: target.id }
    });
  };

  const score = async (session: TestSession, minion: MinionCard) => {
    const playerId = minion.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.dispatch({ type: 'score', payload: { playerId, minionId: minion.id } });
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

  const minionsOf = (session: TestSession, blueprintId: string, zone?: Zone) =>
    session.player1.minions.filter(
      minion => minion.blueprintId === blueprintId && (!zone || minion.location === zone)
    );

  describe('Double Attack', () => {
    it('readies the minion after its first attack each turn, not its second', async () => {
      const session = await start();
      const kiri = await add(session, p1, 'dagger-kiri', LEFT, 0);
      const enemy = await add(session, p2, wall.id, LEFT, 0);

      await attack(session, kiri, enemy);
      expect(kiri.isExhausted).toBe(false);

      await attack(session, kiri, enemy);
      expect(kiri.isExhausted).toBe(true);

      await nextTurn(session);
      await attack(session, kiri, enemy);
      expect(kiri.isExhausted).toBe(false);
    });

    it('prevents scoring and using abilities after the first attack, until the end of the turn', async () => {
      const session = await start();
      const minion = await add(session, p1, caster.id, LEFT, 0);
      const enemy = await add(session, p2, wall.id, LEFT, 0);
      await minion.modifiers.add(new DoubleAttackModifier(session.game, minion));
      const abilityId = caster.abilities[0].id;

      await giveInitiativeTo(session, p1);
      expect(minion.canScore).toBe(true);
      expect(minion.canUseAbility(abilityId)).toBe(true);

      await attack(session, minion, enemy);
      await giveInitiativeTo(session, p1);
      expect(minion.isExhausted).toBe(false);
      expect(minion.canMoveManually).toBe(true);
      expect(minion.potentialAttackTargets).toHaveLength(1);
      expect(minion.canScore).toBe(false);
      expect(minion.canUseAbility(abilityId)).toBe(false);

      // readied again by another effect
      await attack(session, minion, enemy);
      await minion.wakeUp();
      await giveInitiativeTo(session, p1);
      expect(minion.canScore).toBe(false);
      expect(minion.canUseAbility(abilityId)).toBe(false);

      await nextTurn(session);
      await giveInitiativeTo(session, p1);
      expect(minion.canScore).toBe(true);
      expect(minion.canUseAbility(abilityId)).toBe(true);
    });
  });

  describe('Phalanxar', () => {
    it('takes 1 less damage, but still takes some', async () => {
      const session = await start();
      const phalanxar = await add(session, p1, 'phalanxar', LEFT, 0);

      await phalanxar.takeDamage(phalanxar, new AbilityDamage(2));
      expect(phalanxar.remainingHp).toBe(phalanxar.maxHp - 1);

      await phalanxar.takeDamage(phalanxar, new AbilityDamage(1));
      expect(phalanxar.remainingHp).toBe(phalanxar.maxHp - 1);
    });
  });

  describe('Silithar Eggs', () => {
    it('leaves an Egg where it died, that hatches there into a ready Young Silithar next turn', async () => {
      const session = await start();
      const silithar = await add(session, p1, 'young-silithar', LEFT, 1);

      await silithar.destroy(silithar);

      const egg = session.getBoardSpace(p1, LEFT, 1).card as MinionCard;
      expect(egg?.blueprintId).toBe('egg');
      expect(getHatchling(egg)?.id).toBe('young-silithar');
      expect(egg.canAttack(egg)).toBe(false);

      await nextTurn(session);

      expect(minionsOf(session, 'egg')).toHaveLength(0);
      const hatchling = session.getBoardSpace(p1, LEFT, 1).card as MinionCard;
      expect(hatchling?.blueprintId).toBe('young-silithar');
      expect(hatchling.equals(silithar)).toBe(false);
      expect(hatchling.isExhausted).toBe(false);
    });

    it.each(['veteran-silithar', 'silithar-elder'])(
      '%s leaves an Egg of itself where it died',
      async blueprintId => {
        const session = await start();
        const silithar = await add(session, p1, blueprintId, RIGHT, 2);

        await silithar.destroy(silithar);

        const egg = session.getBoardSpace(p1, RIGHT, 2).card as MinionCard;
        expect(egg?.blueprintId).toBe('egg');
        expect(getHatchling(egg)?.id).toBe(blueprintId);
      }
    );

    it('hatches without dying: the Egg is banished, nothing goes to the discard pile', async () => {
      const session = await start();
      const silithar = await add(session, p1, 'young-silithar', LEFT, 0);
      await silithar.destroy(silithar);
      const [egg] = minionsOf(session, 'egg');
      const discarded = session.player1.cardManager.discardPile.size;

      await nextTurn(session);

      expect(egg.location).toBe(CARD_LOCATIONS.BANISH_PILE);
      expect(session.player1.cardManager.discardPile.size).toBe(discarded);
    });

    it('can be attacked on a battlefield, and does not hatch once destroyed', async () => {
      const session = await start();
      const silithar = await add(session, p1, 'young-silithar', LEFT, 0);
      const enemy = await add(session, p2, 'veteran-silithar', LEFT, 0);
      await silithar.destroy(silithar);
      const [egg] = minionsOf(session, 'egg');

      await attack(session, enemy, egg);
      expect(egg.location).toBe(CARD_LOCATIONS.DISCARD_PILE);

      await nextTurn(session);
      expect(minionsOf(session, 'young-silithar')).toHaveLength(0);
    });

    it('lays its Egg where it died even with a full base', async () => {
      const session = await start();
      const size = session.player1.boardSide.base.length;
      for (let i = 0; i < size; i++) await add(session, p1, filler.id, 'base', i);
      const silithar = await add(session, p1, 'young-silithar', LEFT, 0);

      await silithar.destroy(silithar);

      expect(minionsOf(session, 'egg', LEFT)).toHaveLength(1);
    });

    it('hatches at the start of the next turn when laid at the end of a turn', async () => {
      const session = await start();
      await add(session, p2, 'spirit-harvester', LEFT, 0);
      const silithar = await add(session, p1, 'young-silithar', LEFT, 0);
      await silithar.takeDamage(silithar, new AbilityDamage(silithar.remainingHp - 1));

      await nextTurn(session);

      expect(silithar.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(minionsOf(session, 'egg')).toHaveLength(0);
      const [hatchling] = minionsOf(session, 'young-silithar', LEFT);
      expect(hatchling).toBeDefined();
      expect(hatchling.equals(silithar)).toBe(false);
    });

    it('waits for the next turn when laid during a start of turn', async () => {
      const session = await start();
      // an Egg laid while the turn starts: the hatching of that start of turn has already been decided
      const unsub = session.game.on(GAME_EVENTS.TURN_START, async () => {
        unsub();
        await layEgg(session.game, source, youngSilithar);
      });
      const source = await add(session, p1, filler.id, 'base', 0);

      await nextTurn(session);
      expect(minionsOf(session, 'egg')).toHaveLength(1);

      await nextTurn(session);
      expect(minionsOf(session, 'egg')).toHaveLength(0);
    });
  });

  describe('Silithar Elder', () => {
    it('lays an Egg of Young Silithar in the base when it scores', async () => {
      const session = await start();
      const elder = await add(session, p1, 'silithar-elder', LEFT, 0);

      await score(session, elder);

      const [egg] = minionsOf(session, 'egg', 'base');
      expect(egg).toBeDefined();
      expect(getHatchling(egg)?.id).toBe('young-silithar');
    });
  });

  describe('Veteran Silithar', () => {
    it('gains influence with the damage left over from destroying a minion', async () => {
      const session = await start();
      const veteran = await add(session, p1, 'veteran-silithar', LEFT, 0);
      const enemy = await add(session, p2, filler.id, LEFT, 0);
      await enemy.exhaust();

      await attack(session, veteran, enemy);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(
        veteran.atk - filler.maxHp
      );
    });
  });

  describe('Omniseer', () => {
    it('hatches every Egg of its player when it enters', async () => {
      const session = await start();
      const source = await add(session, p1, filler.id, LEFT, 0);
      await layEgg(session.game, source, youngSilithar);
      await layEgg(session.game, source, youngSilithar);

      await play(session, 'omniseer', 'base', 3);

      expect(minionsOf(session, 'egg')).toHaveLength(0);
      expect(minionsOf(session, 'young-silithar', 'base')).toHaveLength(2);
    });
  });

  describe('Makantor Warbeast', () => {
    it('can be played at a battlefield', async () => {
      const session = await start();
      const warbeast = await play(session, 'makantor-warbeast', LEFT, 0);

      expect(warbeast.location).toBe(LEFT);
    });

    it('deals 2 cleave damage to the other enemies on its battlefield', async () => {
      const session = await start();
      const warbeast = await add(session, p1, 'makantor-warbeast', LEFT, 0);
      const target = await add(session, p2, wall.id, LEFT, 0);
      const other = await add(session, p2, wall.id, LEFT, 1);
      const elsewhere = await add(session, p2, wall.id, RIGHT, 0);

      await attack(session, warbeast, target);

      expect(target.remainingHp).toBe(wall.maxHp - warbeast.atk);
      expect(other.remainingHp).toBe(wall.maxHp - 2);
      expect(elsewhere.remainingHp).toBe(wall.maxHp);
    });
  });

  describe('Spirit Harvester', () => {
    it('deals 1 damage to the enemy minions on its battlefield at the end of the turn', async () => {
      const session = await start();
      await add(session, p1, 'spirit-harvester', LEFT, 0);
      const enemy = await add(session, p2, wall.id, LEFT, 0);
      const enemyElsewhere = await add(session, p2, wall.id, RIGHT, 0);
      const ally = await add(session, p1, wall.id, LEFT, 1);

      await nextTurn(session);

      expect(enemy.remainingHp).toBe(wall.maxHp - 1);
      expect(enemyElsewhere.remainingHp).toBe(wall.maxHp);
      expect(ally.remainingHp).toBe(wall.maxHp);
    });

    it('does nothing from the base', async () => {
      const session = await start();
      await add(session, p1, 'spirit-harvester', 'base', 0);
      const enemy = await add(session, p2, wall.id, 'base', 0);

      await nextTurn(session);

      expect(enemy.remainingHp).toBe(wall.maxHp);
    });
  });

  describe('Vindicator', () => {
    it('gives another ally on the battlefield it engages at Double Attack this turn', async () => {
      const session = await start();
      const vindicator = await add(session, p1, 'vindicator', 'base', 0);
      const ally = await add(session, p1, filler.id, LEFT, 0);
      await add(session, p1, filler.id, RIGHT, 0);

      await giveInitiativeTo(session, p1);
      const moving = session.move(p1, vindicator.id, LEFT, 1);
      await waitForTargeting(session);
      await select(session, ally);
      await moving;

      expect(ally.modifiers.has(DoubleAttackModifier)).toBe(true);
      expect(vindicator.modifiers.has(DoubleAttackModifier)).toBe(false);

      await nextTurn(session);
      expect(ally.modifiers.has(DoubleAttackModifier)).toBe(false);
    });

    it('does nothing without another ally there', async () => {
      const session = await start();
      const vindicator = await add(session, p1, 'vindicator', 'base', 0);

      await giveInitiativeTo(session, p1);
      await session.move(p1, vindicator.id, LEFT, 0);

      expect(vindicator.location).toBe(LEFT);
      expect(vindicator.modifiers.has(DoubleAttackModifier)).toBe(false);
    });
  });

  describe('Vaath the Immortal', () => {
    it('gives its minions +0/+1/+1, and Overwhelm until the end of the turn', async () => {
      const session = await start();
      const ally = await add(session, p1, filler.id, LEFT, 0);
      const enemy = await add(session, p2, filler.id, LEFT, 0);
      const { atk, maxHp } = ally;

      const vaath = await play(session, 'vaath-the-immortal', 'base', 1);

      expect(ally.atk).toBe(atk + 1);
      expect(ally.maxHp).toBe(maxHp + 1);
      expect(hasOverwhelm(ally)).toBe(true);
      // in base: it only overwhelms once at a battlefield
      expect(vaath.modifiers.has('vaath-overwhelm')).toBe(true);
      expect(hasOverwhelm(enemy)).toBe(false);

      await nextTurn(session);
      expect(hasOverwhelm(ally)).toBe(false);
      expect(vaath.modifiers.has('vaath-overwhelm')).toBe(false);
      expect(ally.atk).toBe(atk + 1);
    });

    it('leaves the Overwhelm a minion has of its own', async () => {
      const session = await start();
      const veteran = await add(session, p1, 'veteran-silithar', LEFT, 0);

      await play(session, 'vaath-the-immortal', 'base', 1);
      await nextTurn(session);

      expect(hasOverwhelm(veteran)).toBe(true);
    });
  });

  describe('Overwhelm when retaliating', () => {
    it('gains influence equal to the excess damage', async () => {
      const session = await start();
      const veteran = await add(session, p1, 'veteran-silithar', LEFT, 0);
      const enemy = await add(session, p2, weakling.id, LEFT, 0);

      await attack(session, enemy, veteran);

      expect(enemy.isAlive).toBe(false);
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(
        veteran.atk - weakling.maxHp
      );
      expect(session.player2.boardSide.leftBattlefield.commandmentScore).toBe(0);
    });

    it('gains influence even if the attack destroys it', async () => {
      const session = await start();
      const defender = await add(session, p1, 'gorehorn', LEFT, 0);
      const attacker = await add(session, p2, 'gorehorn', LEFT, 0);
      const excess = attacker.atk - defender.maxHp;

      await attack(session, attacker, defender);

      expect(attacker.isAlive).toBe(false);
      expect(defender.isAlive).toBe(false);
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(excess);
      expect(session.player2.boardSide.leftBattlefield.commandmentScore).toBe(excess);
    });

    it('does not gain influence while exhausted, as it does not retaliate', async () => {
      const session = await start();
      const veteran = await add(session, p1, 'veteran-silithar', LEFT, 0);
      const enemy = await add(session, p2, weakling.id, LEFT, 0);
      await veteran.exhaust();

      await attack(session, enemy, veteran);

      expect(enemy.isAlive).toBe(true);
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
    });

    it('makes the AI less willing to attack into it', async () => {
      const session = await start();
      const veteran = await add(session, p1, 'veteran-silithar', LEFT, 0);
      const enemy = await add(session, p2, weakling.id, LEFT, 0);
      const withOverwhelm = evaluateMinionThreatForAttack(session.game, enemy, veteran);

      await veteran.modifiers.remove('overwhelm');

      expect(hasOverwhelm(veteran)).toBe(false);
      expect(withOverwhelm).toBeLessThan(
        evaluateMinionThreatForAttack(session.game, enemy, veteran)
      );
    });
  });

  describe('Overwhelm from several sources', () => {
    it('gains the influence once', async () => {
      const session = await start();
      const veteran = await add(session, p1, 'veteran-silithar', LEFT, 0);
      // Vaath gives Overwhelm to a minion overwhelming already
      await play(session, 'vaath-the-immortal', 'base', 0);
      const enemy = await add(session, p2, filler.id, LEFT, 0);
      await enemy.exhaust();

      await attack(session, veteran, enemy);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(
        veteran.atk - filler.maxHp
      );
    });
  });

  describe('Grimrock', () => {
    it('takes 1 less damage', async () => {
      const session = await start();
      const grimrock = await add(session, p1, 'grimrock', LEFT, 0);
      const enemy = await add(session, p2, brute.id, LEFT, 0);

      await attack(session, enemy, grimrock);

      expect(grimrock.remainingHp).toBe(grimrock.maxHp - (enemy.atk - 1));
    });

    it('protects its allies on its battlefield', async () => {
      const session = await start();
      const grimrock = await add(session, p1, 'grimrock', LEFT, 0);
      const ally = await add(session, p1, filler.id, LEFT, 1);
      const elsewhere = await add(session, p1, filler.id, RIGHT, 0);
      const enemy = await add(session, p2, wall.id, LEFT, 0);

      expect(ally.canBeAttacked(enemy)).toBe(false);
      expect(grimrock.canBeAttacked(enemy)).toBe(true);
      expect(elsewhere.canBeAttacked(enemy)).toBe(true);
    });
  });

  describe('Elucidator', () => {
    it('makes the opponent Reserve a card when it enters', async () => {
      const session = await start();
      const reserved = session.getCardsInReserve(p2).length;

      await play(session, 'elucidator', 'base', 0);

      expect(session.getCardsInReserve(p2)).toHaveLength(reserved + 1);
      expect(session.getCardsInReserve(p1)).toHaveLength(0);
    });
  });

  describe('Catalyst Quillbeast', () => {
    it('deals 2 damage split among the enemies on its battlefield when an allied Egg hatches', async () => {
      const session = await start();
      const quillbeast = await add(session, p1, 'catalyst-quillbeast', LEFT, 0);
      const here = [
        await add(session, p2, wall.id, LEFT, 0),
        await add(session, p2, wall.id, LEFT, 1)
      ];
      const elsewhere = await add(session, p2, wall.id, RIGHT, 0);
      await layEgg(session.game, quillbeast, youngSilithar);
      await layEgg(session.game, elsewhere, youngSilithar);

      await nextTurn(session);

      const damageTaken = here.reduce(
        (total, enemy) => total + enemy.maxHp - enemy.remainingHp,
        0
      );
      expect(damageTaken).toBe(2);
      expect(elsewhere.remainingHp).toBe(elsewhere.maxHp);
      expect(quillbeast.remainingHp).toBe(quillbeast.maxHp);
    });

    it('does nothing from the base', async () => {
      const session = await start();
      const quillbeast = await add(session, p1, 'catalyst-quillbeast', 'base', 0);
      const enemy = await add(session, p2, wall.id, LEFT, 0);
      await layEgg(session.game, quillbeast, youngSilithar);

      await nextTurn(session);

      expect(minionsOf(session, 'young-silithar')).toHaveLength(1);
      expect(enemy.remainingHp).toBe(enemy.maxHp);
    });
  });

  describe('Oropsisaur', () => {
    it('gains +0/+1/+2 at the start of each turn', async () => {
      const session = await start();
      const oropsisaur = await add(session, p1, 'oropsisaur', 'base', 0);

      await nextTurn(session);
      expect(oropsisaur.atk).toBe(oropsisaur.blueprint.atk + 1);
      expect(oropsisaur.maxHp).toBe(oropsisaur.blueprint.maxHp + 2);

      await nextTurn(session);
      expect(oropsisaur.atk).toBe(oropsisaur.blueprint.atk + 2);
      expect(oropsisaur.maxHp).toBe(oropsisaur.blueprint.maxHp + 4);
    });
  });

  describe('Moloki Huntress', () => {
    const layEggAt = (
      session: TestSession,
      source: MinionCard,
      zone: Zone,
      index: number
    ) =>
      layEgg(session.game, source, youngSilithar, {
        space: session.getBoardSpace(p1, zone, index)
      }) as Promise<MinionCard>;

    it('makes an allied Egg destroyed on a battlefield gain 1 influence there', async () => {
      const session = await start();
      const huntress = await add(session, p1, 'moloki-huntress', 'base', 0);
      const egg = await layEggAt(session, huntress, LEFT, 0);

      await egg.destroy(egg);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(1);
    });

    it('gives 1 more influence with each Huntress', async () => {
      const session = await start();
      const huntress = await add(session, p1, 'moloki-huntress', 'base', 0);
      await add(session, p1, 'moloki-huntress', 'base', 1);
      const egg = await layEggAt(session, huntress, LEFT, 0);

      await egg.destroy(egg);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(2);
    });

    it('gives nothing for an Egg destroyed in the base, or one that hatches', async () => {
      const session = await start();
      const huntress = await add(session, p1, 'moloki-huntress', 'base', 0);
      const inBase = await layEggAt(session, huntress, 'base', 1);
      await layEggAt(session, huntress, LEFT, 0);

      await inBase.destroy(inBase);
      await nextTurn(session);

      expect(minionsOf(session, 'young-silithar', LEFT)).toHaveLength(1);
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
    });
  });
  describe('Mandrake', () => {
    it('costs 1 less for each allied minion destroyed by combat this game', async () => {
      const session = await start();
      const mandrake = await session.addCardToHand<MinionCard>(p1, 'mandrake');
      const cost = mandrake.manaCost;
      const defender = await add(session, p1, weakling.id, LEFT, 0);
      const enemy = await add(session, p2, brute.id, LEFT, 0);

      await attack(session, enemy, defender);
      expect(defender.isOnBoard).toBe(false);
      expect(mandrake.manaCost).toBe(cost - 1);

      // attacking and dying to the retaliation counts too
      await nextTurn(session);
      const attacker = await add(session, p1, weakling.id, LEFT, 0);
      await attack(session, attacker, enemy);
      expect(attacker.isOnBoard).toBe(false);
      expect(mandrake.manaCost).toBe(cost - 2);
    });

    it('ignores enemies, and allies destroyed by something else than combat', async () => {
      const session = await start();
      const mandrake = await session.addCardToHand<MinionCard>(p1, 'mandrake');
      const cost = mandrake.manaCost;
      const attacker = await add(session, p1, brute.id, LEFT, 0);
      const enemy = await add(session, p2, weakling.id, LEFT, 0);
      const damaged = await add(session, p1, weakling.id, RIGHT, 0);
      const destroyed = await add(session, p1, filler.id, RIGHT, 1);

      await attack(session, attacker, enemy);
      await damaged.takeDamage(attacker, new AbilityDamage(1));
      await destroyed.destroy(attacker);

      expect(enemy.isOnBoard).toBe(false);
      expect(damaged.isOnBoard).toBe(false);
      expect(destroyed.isOnBoard).toBe(false);
      expect(mandrake.manaCost).toBe(cost);
    });
  });

  describe('Unstable Leviathan', () => {
    it('deals 4 damage to all other minions on its battlefield at the start of the turn', async () => {
      const session = await start();
      const leviathan = await add(session, p1, 'unstable-leviathan', LEFT, 0);
      const ally = await add(session, p1, filler.id, LEFT, 1);
      const enemy = await add(session, p2, wall.id, LEFT, 0);
      const elsewhere = await add(session, p2, wall.id, RIGHT, 0);

      await nextTurn(session);

      expect(ally.isOnBoard).toBe(false);
      expect(enemy.remainingHp).toBe(wall.maxHp - 4);
      expect(elsewhere.remainingHp).toBe(wall.maxHp);
      expect(leviathan.remainingHp).toBe(leviathan.maxHp);
    });

    it('does nothing from the base', async () => {
      const session = await start();
      await add(session, p1, 'unstable-leviathan', 'base', 0);
      const ally = await add(session, p1, filler.id, 'base', 1);

      await nextTurn(session);

      expect(ally.remainingHp).toBe(filler.maxHp);
    });
  });

  describe('Kujata', () => {
    it('makes your minions cost 1 less from a battlefield, and damages them when they are played', async () => {
      const session = await start();
      const inHand = await session.addCardToHand<MinionCard>(p1, 'young-silithar');
      const enemyCard = await session.addCardToHand<MinionCard>(p2, 'young-silithar');
      await add(session, p1, 'kujata', LEFT, 0);

      expect(inHand.manaCost).toBe(inHand.blueprint.manaCost - 1);
      expect(enemyCard.manaCost).toBe(enemyCard.blueprint.manaCost);

      const played = await play(session, 'young-silithar', 'base', 0);
      expect(played.remainingHp).toBe(played.maxHp - 1);
      expect(inHand.manaCost).toBe(inHand.blueprint.manaCost - 1);
    });

    it('does nothing from the base', async () => {
      const session = await start();
      const inHand = await session.addCardToHand<MinionCard>(p1, 'young-silithar');
      await add(session, p1, 'kujata', 'base', 0);

      expect(inHand.manaCost).toBe(inHand.blueprint.manaCost);
      const played = await play(session, 'young-silithar', 'base', 1);
      expect(played.remainingHp).toBe(played.maxHp);
    });
  });

  describe('Earth Walker', () => {
    it('has +1/+1/+0 while you control an Egg', async () => {
      const session = await start();
      const walker = await add(session, p1, 'earth-walker', LEFT, 0);
      const { commandment, atk, maxHp } = walker;

      const egg = (await layEgg(session.game, walker, youngSilithar)) as MinionCard;
      expect(walker.commandment).toBe(commandment + 1);
      expect(walker.atk).toBe(atk + 1);
      expect(walker.maxHp).toBe(maxHp);

      await egg.destroy(egg);
      expect(walker.commandment).toBe(commandment);
      expect(walker.atk).toBe(atk);
      expect(walker.maxHp).toBe(maxHp);
    });
  });

  describe('Lavalasher', () => {
    it('makes every minion on a battlefield deal 2 damage to the minion in front of it, when it attacks', async () => {
      const session = await start();
      const lavalasher = await add(session, p1, 'lavalasher', LEFT, 0);
      const target = await add(session, p2, wall.id, LEFT, 0);
      const ally = await add(session, p1, filler.id, LEFT, 1);
      const facingAlly = await add(session, p2, wall.id, LEFT, 1);
      const alone = await add(session, p2, wall.id, LEFT, 2);
      const otherAlly = await add(session, p1, filler.id, RIGHT, 0);
      const otherEnemy = await add(session, p2, filler.id, RIGHT, 0);
      const inBase = await add(session, p1, filler.id, 'base', 0);

      await attack(session, lavalasher, target);

      expect(target.remainingHp).toBe(wall.maxHp - 2 - lavalasher.atk);
      expect(lavalasher.remainingHp).toBe(lavalasher.maxHp - 2 - target.atk);
      expect(ally.remainingHp).toBe(filler.maxHp - 2);
      expect(facingAlly.remainingHp).toBe(wall.maxHp - 2);
      expect(alone.remainingHp).toBe(wall.maxHp);
      expect(otherAlly.remainingHp).toBe(filler.maxHp - 2);
      expect(otherEnemy.remainingHp).toBe(filler.maxHp - 2);
      expect(inBase.remainingHp).toBe(filler.maxHp);
    });
  });
});
