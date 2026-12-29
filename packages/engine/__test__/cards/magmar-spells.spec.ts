import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import {
  evaluateDamage,
  evaluateMinionMovementReward,
  evaluateStun,
  predictCombat
} from '../../src/ai/evaluation';
import type { BoardSpace } from '../../src/board/board-space.entity';
import { KEYWORDS } from '../../src/card/card-keywords';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { getHatchling } from '../../src/card/egg-utils';
import { FACTION_IDS } from '../../src/card/factions/factions';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import {
  GAME_PHASES,
  INTERACTION_STATES,
  type InteractionState
} from '../../src/game/game.enums';
import { ShieldModifier } from '../../src/modifier/modifiers/shield.modifier';
import { SimpleStatsBuffModifier } from '../../src/modifier/modifiers/simple-stats-modifier';
import {
  REMOVE_STUN_ABILITY_ID,
  StunnedModifier
} from '../../src/modifier/modifiers/stunned.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Zone = 'base' | typeof LEFT | typeof RIGHT;

const ABILITY_ID = 'test-ability';

const makeMinion = (
  id: string,
  atk: number,
  maxHp: number,
  abilities: MinionBlueprint['abilities'] = []
): MinionBlueprint => ({
  ...makeTestMinion({ id, manaSupply: 2, maxHp }),
  atk,
  commandment: 1,
  abilities
});

const filler = makeMinion('test-filler', 2, 4);
const weak = makeMinion('test-weak', 1, 2);
const strong = makeMinion('test-strong', 4, 6);
const costly = { ...makeMinion('test-costly', 3, 6), manaCost: 5 };
const caster = makeMinion('test-caster', 2, 4, [
  {
    id: ABILITY_ID,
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
]);

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Magmar spells', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, weak, strong, costly, caster)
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
    zone: Zone,
    index: number,
    blueprintId: string = filler.id
  ) => session.addMinionToBoard(playerId, blueprintId, zone, index);

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const isCard = (target: AnyCard | BoardSpace): target is AnyCard =>
    'blueprint' in target;

  const waitForSelection = (session: TestSession, state: InteractionState) =>
    vi.waitFor(() => {
      expect(session.interaction.state).toBe(state);
      expect(session.game.inputSystem.isPaused).toBe(true);
    });

  const cast = async (
    session: TestSession,
    blueprintId: string,
    target: AnyCard | BoardSpace = session.getBoardSpace(p1, LEFT, 0)
  ) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, spell.id);
    await waitForSelection(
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
    await playing;
    expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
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

  const evaluatePlay = async (session: TestSession, blueprintId: string) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    const value = spell.blueprint.aiHints.shouldPlay(session.game, spell);
    await spell.sendToBanishPile();
    return value;
  };

  const isStunned = (minion: MinionCard) => minion.modifiers.has(StunnedModifier);

  const damageTaken = (minion: MinionCard) => minion.maxHp - minion.remainingHp;

  const hurt = (minion: MinionCard, amount: number) =>
    minion.takeDamage(minion, new AbilityDamage(amount));

  const whatItCanDo = (minion: MinionCard) => ({
    move: minion.canMoveManually,
    attack: minion.potentialAttackTargets.length > 0,
    score: minion.canScore,
    ability: minion.canUseAbility(ABILITY_ID),
    abilityShownAsUsable: minion.abilityManager.getAbility(ABILITY_ID)!.serialize().canUse
  });

  const everything = {
    move: true,
    attack: true,
    score: true,
    ability: true,
    abilityShownAsUsable: true
  };
  const nothing = {
    move: false,
    attack: false,
    score: false,
    ability: false,
    abilityShownAsUsable: false
  };

  describe('Stunned', () => {
    const stun = (
      session: TestSession,
      minion: MinionCard,
      source: AnyCard,
      amount = 2
    ) => minion.modifiers.add(new StunnedModifier(session.game, source, { amount }));

    const canRemoveStun = (minion: MinionCard) =>
      minion.canUseAbility(REMOVE_STUN_ABILITY_ID);

    const setup = async () => {
      const session = await start();
      const minion = await add(session, p1, LEFT, 0, caster.id);
      const enemy = await add(session, p2, LEFT, 0);
      await giveInitiativeTo(session, p1);
      expect(whatItCanDo(minion)).toEqual(everything);
      await stun(session, minion, enemy);
      return { session, minion, enemy };
    };

    it('prevents moving, attacking, scoring and using abilities', async () => {
      const { minion } = await setup();
      expect(minion.keywordManager.keywords).toContain(KEYWORDS.STUNNED);
      expect(minion.isExhausted).toBe(false);
      expect(whatItCanDo(minion)).toEqual(nothing);
    });

    it('does not prevent effects from moving the minion', async () => {
      const { session, minion } = await setup();
      await minion.moveToSpace(session.getBoardSpace(p1, 'base', 0));
      expect(minion.location).toBe(CARD_LOCATIONS.BASE);
      expect(isStunned(minion)).toBe(true);
    });

    it('is not removed by damage', async () => {
      const { minion } = await setup();
      await hurt(minion, 1);
      expect(damageTaken(minion)).toBe(1);
      expect(isStunned(minion)).toBe(true);
      expect(whatItCanDo(minion)).toEqual(nothing);
    });

    it('still retaliates, and stays Stunned', async () => {
      const { session, minion, enemy } = await setup();
      await giveInitiativeTo(session, p2);
      await session.dispatch({
        type: 'declareAttack',
        payload: { playerId: p2, attackerId: enemy.id, targetId: minion.id }
      });
      await vi.waitFor(() => expect(damageTaken(minion)).toBe(enemy.atk));
      await vi.waitFor(() => expect(damageTaken(enemy)).toBe(minion.atk));
      expect(isStunned(minion)).toBe(true);
    });

    it('ends with the turn, once', async () => {
      const { session, minion, enemy } = await setup();
      await nextTurn(session);
      expect(isStunned(minion)).toBe(false);
      expect(canRemoveStun(minion)).toBe(false);

      // the expired one must not take the next one away
      await stun(session, minion, enemy);
      await stun(session, minion, enemy);
      await giveInitiativeTo(session, p1);
      expect(whatItCanDo(minion)).toEqual(nothing);
      expect(canRemoveStun(minion)).toBe(true);
    });

    it('is removed by its controller paying its amount, which costs the initiative', async () => {
      const { session, minion } = await setup();
      const { player } = minion;
      player.manaManager.set(3);

      await session.useAbility(p1, minion.id, REMOVE_STUN_ABILITY_ID);

      expect(isStunned(minion)).toBe(false);
      expect(minion.keywordManager.keywords).not.toContain(KEYWORDS.STUNNED);
      expect(minion.isExhausted).toBe(false);
      expect(minion.abilityManager.hasAbility(REMOVE_STUN_ABILITY_ID)).toBe(false);
      expect(player.mana).toBe(1);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p2);
      await giveInitiativeTo(session, p1);
      expect(whatItCanDo(minion)).toEqual(everything);
    });

    it('cannot be removed without the mana for it', async () => {
      const { minion } = await setup();
      minion.player.manaManager.set(1);
      expect(canRemoveStun(minion)).toBe(false);
    });

    it('can be removed from an exhausted minion', async () => {
      const { session, minion } = await setup();
      await minion.exhaust();
      expect(canRemoveStun(minion)).toBe(true);

      await session.useAbility(p1, minion.id, REMOVE_STUN_ABILITY_ID);

      expect(isStunned(minion)).toBe(false);
      expect(minion.isExhausted).toBe(true);
    });

    it('keeps the highest amount when stunned several times', async () => {
      const { session, minion, enemy } = await setup();
      const getCost = () =>
        minion.abilityManager.getAbility(REMOVE_STUN_ABILITY_ID)!.serialize().manaCost;

      await stun(session, minion, enemy, 3);
      expect(getCost()).toBe(3);
      await stun(session, minion, enemy, 1);
      expect(getCost()).toBe(3);
      expect(minion.modifiers.get(StunnedModifier)!.serialize().name).toBe('Stun 3');
    });

    it('is worth no more for the AI than the mana that removes it', async () => {
      const session = await start();
      const minion = await add(session, p1, LEFT, 0, strong.id);
      const evaluate = (amount: number) =>
        evaluateStun(session.game, minion.player.opponent, minion, amount);

      minion.player.manaManager.set(2);
      expect(evaluate(1)).toBeGreaterThan(0);
      expect(evaluate(1)).toBeLessThan(evaluate(3));
      minion.player.manaManager.set(0);
      expect(evaluate(1)).toBe(evaluate(3));
    });

    it('is worth removing for the AI, unless the minion already acted', async () => {
      const { session, minion } = await setup();
      const evaluateRemoval = () =>
        new AIMoveEvaluator(session.game, p1)
          .getPossibleMoves()
          .find(
            ({ input }) =>
              input.type === 'declareUseCardAbility' &&
              input.payload.abilityId === REMOVE_STUN_ABILITY_ID
          )!.score;
      expect(evaluateRemoval()).toBeGreaterThan(0);
      await minion.exhaust();
      expect(evaluateRemoval()).toBe(0);
    });
  });

  describe('Tremor', () => {
    const locationAt = (session: TestSession, zone: typeof LEFT | typeof RIGHT) =>
      session.player1.boardSide[zone === LEFT ? 'leftBattlefield' : 'rightBattlefield']
        .sharedLocationCard!;

    const moveTo = async (
      session: TestSession,
      minion: MinionCard,
      zone: typeof LEFT | typeof RIGHT,
      index = 0
    ) => {
      const playerId = minion.player.id as TestPlayerId;
      await giveInitiativeTo(session, playerId);
      await session.move(playerId, minion.id, zone, index);
    };

    it('moves the minions of both players at the battlefield to their base', async () => {
      const session = await start();
      const here = [
        await add(session, p1, LEFT, 0),
        await add(session, p2, LEFT, 0),
        await add(session, p2, LEFT, 1)
      ];
      const elsewhere = await add(session, p2, RIGHT, 0);

      await cast(session, 'tremor');
      expect(here.map(minion => minion.location)).toEqual(['base', 'base', 'base']);
      expect(here.map(minion => minion.player.id)).toEqual([p1, p2, p2]);
      expect(here.map(damageTaken)).toEqual([0, 0, 0]);
      expect(elsewhere.location).toBe(RIGHT);
    });

    it('leaves the minions without room in their base where they are', async () => {
      const session = await start();
      const enemies = [await add(session, p2, LEFT, 0), await add(session, p2, LEFT, 1)];
      const ally = await add(session, p1, LEFT, 0);
      const baseSize = session.player2.boardSide.base.length;
      // room for a single one
      for (let index = 0; index < baseSize - 1; index++) {
        await add(session, p2, 'base', index);
      }

      await cast(session, 'tremor');
      expect(enemies.map(minion => minion.location)).toEqual(['base', LEFT]);
      expect(ally.location).toBe('base');
    });

    it('deals 2 damage to the minions of both players moving there, and shows it on the battlefield', async () => {
      const session = await start();
      const mover = await add(session, p1, 'base', 0);
      const enemy = await add(session, p2, 'base', 0);
      const elsewhere = await add(session, p1, 'base', 1);
      const triggered: AnyCard[] = [];
      session.game.on('card.effect_triggered', async event => {
        triggered.push(event.data.card);
      });

      await cast(session, 'tremor');
      expect(triggered).toEqual([]);
      const location = locationAt(session, LEFT);
      await moveTo(session, mover, LEFT);
      await moveTo(session, enemy, LEFT);
      expect([mover, enemy].map(damageTaken)).toEqual([2, 2]);
      expect(triggered).toEqual([location, location]);

      await moveTo(session, elsewhere, RIGHT);
      // summoned there: it did not move
      const summoned = await add(session, p1, LEFT, 1);
      expect([elsewhere, summoned].map(damageTaken)).toEqual([0, 0]);
      expect(triggered).toHaveLength(2);
    });

    it('also hurts the minions moved there by an effect, and stacks', async () => {
      const session = await start();
      const minion = await add(session, p2, 'base', 0, strong.id);
      await cast(session, 'tremor');
      await cast(session, 'tremor');
      await minion.moveToSpace(session.getBoardSpace(p2, LEFT, 0));
      expect(damageTaken(minion)).toBe(4);
    });

    it('destroys a minion with 2 health on arrival', async () => {
      const session = await start();
      const minion = await add(session, p1, 'base', 0, weak.id);
      await cast(session, 'tremor');
      await moveTo(session, minion, LEFT);
      expect(minion.isOnBoard).toBe(false);
      expect(session.getBoardSpace(p1, LEFT, 0).card).toBeNull();
    });

    it('only lasts for the turn', async () => {
      const session = await start();
      const minion = await add(session, p1, 'base', 0);
      await cast(session, 'tremor');
      const location = locationAt(session, LEFT);
      expect(location.modifiers.has('tremor')).toBe(true);
      await nextTurn(session);
      expect(location.modifiers.has('tremor')).toBe(false);
      await moveTo(session, minion, LEFT);
      expect(damageTaken(minion)).toBe(0);
    });

    it('stays at the battlefield when the Locations are swapped', async () => {
      const session = await start();
      const minions = [
        await add(session, p1, 'base', 0),
        await add(session, p1, 'base', 1)
      ];
      const walker = await add(session, p1, 'base', 2, 'rift-walker');
      await cast(session, 'tremor');
      const location = locationAt(session, LEFT);

      await moveTo(session, walker, LEFT);
      expect(damageTaken(walker)).toBe(2);
      expect(locationAt(session, RIGHT)).toBe(location);
      expect(locationAt(session, LEFT).modifiers.has('tremor')).toBe(true);
      expect(location.modifiers.has('tremor')).toBe(false);

      await moveTo(session, minions[0], LEFT, 1);
      await moveTo(session, minions[1], RIGHT);
      expect(minions.map(damageTaken)).toEqual([2, 0]);

      await nextTurn(session);
      expect(locationAt(session, LEFT).modifiers.has('tremor')).toBe(false);
    });

    it('is worth it for the AI when it pushes back more enemies than allies', async () => {
      const session = await start();
      await giveInitiativeTo(session, p1);
      const ally = await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'tremor')).toBeLessThanOrEqual(0);

      await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'tremor')).toBeLessThanOrEqual(0);
      // an ally that already acted has nothing left to lose
      await ally.exhaust();
      expect(await evaluatePlay(session, 'tremor')).toBeGreaterThan(0);
    });

    it('makes the AI less keen on moving there', async () => {
      const session = await start();
      const minion = await add(session, p1, 'base', 0);
      const valueOf = (zone: typeof LEFT | typeof RIGHT) =>
        evaluateMinionMovementReward(
          session.game,
          minion,
          session.getBoardSpace(p1, zone, 0)
        );
      const before = [valueOf(LEFT), valueOf(RIGHT)];
      await cast(session, 'tremor');
      expect(valueOf(LEFT)).toBeLessThan(before[0]);
      expect(valueOf(RIGHT)).toBe(before[1]);
    });
  });

  describe('Overload', () => {
    it('gives +0/+2/+0 for good, and stacks', async () => {
      const session = await start();
      const ally = await add(session, p1, 'base', 0);
      await cast(session, 'overload', ally);
      await cast(session, 'overload', ally);
      expect(ally.atk).toBe(filler.atk + 4);
      await nextTurn(session);
      expect(ally.atk).toBe(filler.atk + 4);
      expect(ally.maxHp).toBe(filler.maxHp);
    });
  });

  describe('Razorskin', () => {
    it('gives all allies +0/+1/+0 and reserves a card', async () => {
      const session = await start();
      const allies = [await add(session, p1, 'base', 0), await add(session, p1, LEFT, 0)];
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'razorskin');
      expect(allies.map(ally => ally.atk)).toEqual([filler.atk + 1, filler.atk + 1]);
      expect(enemy.atk).toBe(filler.atk);
      expect(session.player1.cardManager.reserve.size).toBe(1);
    });
  });

  describe('Natural Selection', () => {
    it('destroys the minion with the lowest attack at the chosen battlefield', async () => {
      const session = await start();
      const victim = await add(session, p2, LEFT, 0);
      const survivors = [
        await add(session, p1, LEFT, 0, strong.id),
        await add(session, p2, LEFT, 1, strong.id),
        await add(session, p2, RIGHT, 0, weak.id),
        await add(session, p2, 'base', 0, weak.id)
      ];
      await cast(session, 'natural-selection');
      expect(victim.isOnBoard).toBe(false);
      expect(survivors.every(minion => minion.isOnBoard)).toBe(true);
    });

    it('lets its caster pick among the tied minions', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemies = [await add(session, p2, LEFT, 0), await add(session, p2, LEFT, 1)];
      const stronger = await add(session, p2, LEFT, 2, strong.id);

      const spell = await session.addCardToHand<SpellCard>(p1, 'natural-selection');
      await giveInitiativeTo(session, p1);
      const playing = session.declarePlay(p1, spell.id);
      await waitForSelection(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(p1, LEFT, 0).id }
      });
      await waitForSelection(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: p1, cardId: enemies[1].id }
      });
      await playing;

      expect(enemies.map(minion => minion.isOnBoard)).toEqual([true, false]);
      expect([ally, stronger].every(minion => minion.isOnBoard)).toBe(true);
    });

    it('needs a minion at a battlefield, and an enemy to lose for the AI', async () => {
      const session = await start();
      await giveInitiativeTo(session, p1);
      const spell = await session.addCardToHand<SpellCard>(p1, 'natural-selection');
      await add(session, p2, 'base', 0);
      expect(spell.canPlay()).toBe(false);

      await add(session, p1, LEFT, 0);
      expect(spell.canPlay()).toBe(true);
      expect(await evaluatePlay(session, 'natural-selection')).toBeLessThanOrEqual(0);
      await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'natural-selection')).toBeGreaterThan(0);
    });
  });

  describe('Plasma Storm', () => {
    it('destroys the minions with 2 attack or less, in the bases too', async () => {
      const session = await start();
      const victims = [
        await add(session, p1, 'base', 0),
        await add(session, p2, 'base', 0),
        await add(session, p1, LEFT, 0),
        await add(session, p2, RIGHT, 0, weak.id)
      ];
      const survivors = [
        await add(session, p1, 'base', 1, strong.id),
        await add(session, p2, LEFT, 0, strong.id)
      ];
      await cast(session, 'plasma-storm');
      expect(victims.some(minion => minion.isOnBoard)).toBe(false);
      expect(survivors.every(minion => minion.isOnBoard)).toBe(true);
    });

    it('spares the Eggs left by the minions it destroys', async () => {
      const session = await start();
      const silithar = await add(session, p1, LEFT, 0, 'young-silithar');
      await cast(session, 'plasma-storm');
      expect(silithar.isOnBoard).toBe(false);
      expect(session.player1.minions.map(minion => minion.blueprintId)).toEqual(['egg']);
    });

    it('is only worth it for the AI when the opponent loses more', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'plasma-storm')).toBeLessThan(0);
      await add(session, p2, LEFT, 0);
      await add(session, p2, LEFT, 1);
      expect(await evaluatePlay(session, 'plasma-storm')).toBeGreaterThan(0);
    });
  });

  describe('Kinetic Equilibrium', () => {
    it('damages both sides of the battlefield, then buffs the allies left there', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const doomed = await add(session, p1, LEFT, 1, weak.id);
      const enemy = await add(session, p2, LEFT, 0);
      const elsewhere = await add(session, p1, RIGHT, 0);

      await cast(session, 'kinetic-equilibrium');
      expect([ally, enemy, elsewhere].map(damageTaken)).toEqual([2, 2, 0]);
      expect([ally, enemy, elsewhere].map(minion => minion.atk)).toEqual([
        filler.atk + 2,
        filler.atk,
        filler.atk
      ]);
      expect(doomed.isOnBoard).toBe(false);
    });
  });

  describe('Amplification', () => {
    it('gives a damaged ally +0/+2/+3 for good', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await hurt(ally, 1);
      await cast(session, 'amplification', ally);
      expect(ally.atk).toBe(filler.atk + 2);
      expect(ally.maxHp).toBe(filler.maxHp + 3);
      expect(ally.remainingHp).toBe(filler.maxHp + 2);
      await nextTurn(session);
      expect(ally.atk).toBe(filler.atk + 2);
    });

    it('needs a damaged ally', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      await hurt(enemy, 1);
      const spell = await session.addCardToHand<SpellCard>(p1, 'amplification');
      expect(spell.blueprint.canPlay(session.game, spell)).toBe(false);
      await hurt(ally, 1);
      expect(spell.blueprint.canPlay(session.game, spell)).toBe(true);
    });
  });

  describe('Chrysalis Burst', () => {
    const eggsOf = (session: TestSession) =>
      session.player1.minions.filter(minion => minion.blueprintId === 'egg');

    it('summons 3 Eggs in the base, hatching into Magmar minions next turn', async () => {
      const session = await start();
      await cast(session, 'chrysalis-burst');
      const eggs = eggsOf(session);
      expect(eggs.map(egg => egg.location)).toEqual(Array(3).fill(CARD_LOCATIONS.BASE));
      const hatchlings = eggs.map(egg => getHatchling(egg)!);
      expect(
        hatchlings.every(
          hatchling => hatchling.collectable && hatchling.factionId === FACTION_IDS.MAGMAR
        )
      ).toBe(true);

      await nextTurn(session);
      expect(eggsOf(session)).toEqual([]);
      expect(session.player1.minions.map(minion => minion.blueprintId).sort()).toEqual(
        hatchlings.map(hatchling => hatchling.id).sort()
      );
    });

    it('tells which minion each Egg hatches into', async () => {
      const session = await start();
      await cast(session, 'chrysalis-burst');
      for (const egg of eggsOf(session)) {
        expect(egg.serialize().description).toContain(
          `I hatch into <rt-card>${getHatchling(egg)!.name}</rt-card>.`
        );
      }
      const emptyEgg = await add(session, p1, LEFT, 0, 'egg');
      expect(emptyEgg.serialize().description).toBe(emptyEgg.description);
    });

    it('only summons the Eggs there is room for', async () => {
      const session = await start();
      const slots = session.player1.boardSide.base.length;
      for (let i = 0; i < slots - 1; i++) await add(session, p1, 'base', i);
      const partial = await evaluatePlay(session, 'chrysalis-burst');
      expect(partial).toBeGreaterThan(0);
      await cast(session, 'chrysalis-burst');
      expect(eggsOf(session)).toHaveLength(1);

      const spell = await session.addCardToHand<SpellCard>(p1, 'chrysalis-burst');
      expect(spell.blueprint.canPlay(session.game, spell)).toBe(false);
    });
  });

  describe('Dampening Wave', () => {
    const attack = async (
      session: TestSession,
      playerId: TestPlayerId,
      attacker: MinionCard,
      target: MinionCard
    ) => {
      await giveInitiativeTo(session, playerId);
      await session.dispatch({
        type: 'declareAttack',
        payload: { playerId, attackerId: attacker.id, targetId: target.id }
      });
      await vi.waitFor(() => expect(damageTaken(target)).toBe(attacker.atk));
      await vi.waitFor(() => expect(attacker.isExhausted).toBe(true));
    };

    it('takes 1 influence from all other minions there when the minion attacks, for good', async () => {
      const session = await start();
      const attacker = await add(session, p1, LEFT, 0);
      const ally = await add(session, p1, LEFT, 1);
      const target = await add(session, p2, LEFT, 0);
      const elsewhere = await add(session, p2, RIGHT, 0);
      const all = [attacker, ally, target, elsewhere];
      await cast(session, 'dampening-wave', attacker);
      expect(all.map(minion => minion.commandment)).toEqual([1, 1, 1, 1]);

      await attack(session, p1, attacker, target);
      expect(all.map(minion => minion.commandment)).toEqual([1, 0, 0, 1]);
      await nextTurn(session);
      expect(all.map(minion => minion.commandment)).toEqual([1, 0, 0, 1]);
    });

    it('can be given to an enemy, and does nothing when it is the one attacked', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'dampening-wave', enemy);
      await attack(session, p1, ally, enemy);
      expect([ally.commandment, enemy.commandment]).toEqual([1, 1]);
    });

    it('is worth it for the AI on an ally that can attack, with more enemies than allies there', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'dampening-wave')).toBe(0);
      await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'dampening-wave')).toBeGreaterThan(0);
      await ally.exhaust();
      expect(await evaluatePlay(session, 'dampening-wave')).toBe(0);
    });

    it('counts in what an attack is worth for the AI', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const target = await add(session, p2, LEFT, 0);
      const evaluateAttack = () =>
        session.game.aiEvaluation.evaluate('attack', 0, {
          player: session.player1,
          attacker: ally,
          target
        });
      expect(evaluateAttack()).toBe(0);
      await cast(session, 'dampening-wave', ally);
      expect(evaluateAttack()).toBeGreaterThan(0);
      await add(session, p1, LEFT, 1);
      await add(session, p1, LEFT, 2);
      expect(evaluateAttack()).toBeLessThan(0);
    });
  });

  describe('Egg Morph', () => {
    it('turns an enemy into an Egg of itself where it was, for its controller', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 1);
      const space = enemy.position!;
      await hurt(enemy, 1);
      await cast(session, 'egg-morph', enemy);
      expect(enemy.isOnBoard).toBe(false);
      const egg = space.card as MinionCard;
      expect(egg.blueprintId).toBe('egg');
      expect(egg.player.id).toBe(p2);

      await nextTurn(session);
      const hatchling = space.card as MinionCard;
      expect(hatchling.blueprintId).toBe(filler.id);
      expect(hatchling.player.id).toBe(p2);
      expect(damageTaken(hatchling)).toBe(0);
    });

    it('does not trigger On Destroyed', async () => {
      const session = await start();
      const silithar = await add(session, p1, LEFT, 0, 'young-silithar');
      await cast(session, 'egg-morph', silithar);
      expect(session.player1.minions).toHaveLength(1);
      expect(getHatchling(session.player1.minions[0])!.id).toBe('young-silithar');
    });

    it('hatches an Egg right away, ready to act', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const space = ally.position!;
      await ally.exhaust();
      await cast(session, 'egg-morph', ally);
      await cast(session, 'egg-morph', space.card as MinionCard);
      const hatchling = space.card as MinionCard;
      expect(hatchling.blueprintId).toBe(filler.id);
      expect(hatchling.isExhausted).toBe(false);
    });

    it('triggers the On Enter effects of the minion hatching right away', async () => {
      const session = await start();
      const gloomchaser = await add(session, p1, LEFT, 0, 'gloomchaser');
      const space = gloomchaser.position!;
      const wraithlings = () =>
        session.player1.minions.filter(minion => minion.blueprintId === 'wraithling');

      await cast(session, 'egg-morph', gloomchaser);
      expect(wraithlings()).toHaveLength(0);
      await cast(session, 'egg-morph', space.card as MinionCard);

      await vi.waitFor(() => expect(wraithlings()).toHaveLength(1));
    });

    it('lets the controller of each hatchling choose for its On Enter as the turn starts', async () => {
      const session = await start();
      const hurtAlly = await add(session, p2, RIGHT, 0);
      await hurt(hurtAlly, 3);
      for (const index of [0, 1]) {
        const mystic = await add(session, p2, LEFT, index, 'healing-mystic');
        await cast(session, 'egg-morph', mystic);
      }
      const turn = session.game.turnSystem.elapsedTurns;
      const first = session.game.turnSystem.initiativePlayer;
      await session.pass(first.id as TestPlayerId);
      const passing = session.pass(first.opponent.id as TestPlayerId);

      // the first one heals 2, the second one what is left
      for (const damageLeft of [1, 0]) {
        await waitForSelection(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
        await session.dispatch({
          type: 'selectCardOnBoard',
          payload: { playerId: p2, cardId: hurtAlly.id }
        });
        await vi.waitFor(() => expect(damageTaken(hurtAlly)).toBe(damageLeft));
      }
      await passing;

      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(INTERACTION_STATES.IDLE)
      );
      expect(session.game.turnSystem.elapsedTurns).toBe(turn + 1);
      expect(session.game.gamePhaseSystem.getContext().state).toBe(GAME_PHASES.MAIN);
    });

    it('tells the AI that Structures, like Eggs, do not retaliate', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0, strong.id);
      expect(predictCombat(ally, enemy).damageToAttacker).toBe(strong.atk);
      const structure = await add(session, p2, LEFT, 1, 'windstorm-obelysk');
      await structure.modifiers.add(
        new SimpleStatsBuffModifier('test-atk', session.game, structure, {
          cmd: 0,
          atk: 3,
          hp: 0
        })
      );
      expect(predictCombat(ally, structure).damageToAttacker).toBe(0);
    });

    it('cannot target an Egg with nothing to hatch into', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0, 'egg');
      const spell = await session.addCardToHand<SpellCard>(p1, 'egg-morph');
      expect(spell.blueprint.canPlay(session.game, spell)).toBe(false);
    });

    it('is worth it for the AI on a ready enemy, not on a ready ally', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'egg-morph')).toBeLessThan(0);
      await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'egg-morph')).toBeGreaterThan(0);
    });
  });

  describe('Flash Reincarnation', () => {
    const addToHand = (session: TestSession, playerId: TestPlayerId, id: string) =>
      session.addCardToHand<MinionCard>(playerId, id);

    const playMinion = async (
      session: TestSession,
      minion: MinionCard,
      index: number
    ) => {
      await giveInitiativeTo(session, p1);
      const playing = session.declarePlay(p1, minion.id);
      await waitForSelection(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', index).id }
      });
      await playing;
      expect(minion.location).toBe(CARD_LOCATIONS.BASE);
    };

    it('makes the next minion cost 2 less and take 2 damage, and only that one', async () => {
      const session = await start();
      const first = await addToHand(session, p1, costly.id);
      const enemyCard = await addToHand(session, p2, costly.id);
      await cast(session, 'flash-reincarnation');
      const second = await addToHand(session, p1, costly.id);
      expect([first, second, enemyCard].map(minion => minion.manaCost)).toEqual([
        3, 3, 5
      ]);

      await playMinion(session, first, 0);
      expect(damageTaken(first)).toBe(2);
      expect(second.manaCost).toBe(5);
      await playMinion(session, second, 1);
      expect(damageTaken(second)).toBe(0);
    });

    it('adds up when several are played', async () => {
      const session = await start();
      const minion = await addToHand(session, p1, costly.id);
      await cast(session, 'flash-reincarnation');
      await cast(session, 'flash-reincarnation');
      expect(minion.manaCost).toBe(1);
      await playMinion(session, minion, 0);
      expect(damageTaken(minion)).toBe(4);
    });

    it('is lost at the end of the turn', async () => {
      const session = await start();
      const minion = await addToHand(session, p1, costly.id);
      await cast(session, 'flash-reincarnation');
      await nextTurn(session);
      expect(minion.manaCost).toBe(5);
      await playMinion(session, minion, 0);
      expect(damageTaken(minion)).toBe(0);
    });

    it('is only worth it for the AI with a minion that survives and that it can afford', async () => {
      const session = await start();
      const hand = session.player1.cardManager.hand;
      for (const card of [...hand]) await card.sendToBanishPile();
      expect(await evaluatePlay(session, 'flash-reincarnation')).toBe(0);
      await addToHand(session, p1, weak.id);
      expect(await evaluatePlay(session, 'flash-reincarnation')).toBe(0);
      await addToHand(session, p1, costly.id);
      expect(await evaluatePlay(session, 'flash-reincarnation')).toBeGreaterThan(0);
    });
  });

  const declareAttack = (
    session: TestSession,
    playerId: TestPlayerId,
    attacker: MinionCard,
    target: MinionCard
  ) =>
    session.dispatch({
      type: 'declareAttack',
      payload: { playerId, attackerId: attacker.id, targetId: target.id }
    });

  const score = async (session: TestSession, minion: MinionCard) => {
    const playerId = minion.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    expect(minion.canScore).toBe(true);
    await session.dispatch({ type: 'score', payload: { playerId, minionId: minion.id } });
    await vi.waitFor(() => expect(minion.isExhausted).toBe(true));
    await vi.waitFor(() => expect(session.game.inputSystem.isPaused).toBe(false));
  };

  const recall = async (minion: MinionCard) => {
    await minion.addToReserve();
    expect(minion.isOnBoard).toBe(false);
  };

  describe('Bloodrage', () => {
    const hasBloodrage = (minion: MinionCard) => minion.modifiers.has('bloodrage');

    const setup = async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, strong.id);
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'bloodrage', ally);
      expect(hasBloodrage(ally)).toBe(true);
      return { session, ally, enemy };
    };

    it('readies the ally the next time it takes damage, once', async () => {
      const { ally } = await setup();
      await ally.exhaust();
      await hurt(ally, 1);
      expect(ally.isExhausted).toBe(false);
      expect(hasBloodrage(ally)).toBe(false);
      await ally.exhaust();
      await hurt(ally, 1);
      expect(ally.isExhausted).toBe(true);
    });

    it('is used up by damage taken while ready, but not by prevented damage', async () => {
      const { session, ally } = await setup();
      await ally.modifiers.add(new ShieldModifier(session.game, ally));
      await hurt(ally, 1);
      expect(hasBloodrage(ally)).toBe(true);
      await hurt(ally, 1);
      expect(hasBloodrage(ally)).toBe(false);
    });

    it('readies an attacker after the retaliation', async () => {
      const { session, ally, enemy } = await setup();
      await giveInitiativeTo(session, p1);
      await declareAttack(session, p1, ally, enemy);
      await vi.waitFor(() => expect(hasBloodrage(ally)).toBe(false));
      await vi.waitFor(() =>
        expect(session.game.turnSystem.initiativePlayer.id).toBe(p2)
      );
      expect(damageTaken(ally)).toBe(2);
      expect(enemy.isOnBoard).toBe(false);
      expect(ally.isExhausted).toBe(false);
    });

    it('readies an exhausted ally that is attacked', async () => {
      const { session, ally, enemy } = await setup();
      await ally.exhaust();
      await giveInitiativeTo(session, p2);
      await declareAttack(session, p2, enemy, ally);
      await vi.waitFor(() => expect(enemy.isExhausted).toBe(true));
      await vi.waitFor(() => expect(ally.isExhausted).toBe(false));
      expect(damageTaken(ally)).toBe(2);
    });

    it('ends with the turn', async () => {
      const { session, ally } = await setup();
      await nextTurn(session);
      expect(hasBloodrage(ally)).toBe(false);
    });

    it('is worth it for the AI on an ally that something can hurt without destroying it', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, strong.id);
      expect(await evaluatePlay(session, 'bloodrage')).toBe(0);
      await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'bloodrage')).toBeGreaterThan(0);
      await ally.exhaust();
      expect(await evaluatePlay(session, 'bloodrage')).toBeGreaterThan(0);
    });
  });

  describe('Diretide Frenzy', () => {
    it('exhausts the ready allies there, which strike the enemies in front of them', async () => {
      const session = await start();
      const strikers = [
        await add(session, p1, LEFT, 0, strong.id),
        await add(session, p1, LEFT, 1)
      ];
      const exhausted = await add(session, p1, LEFT, 2);
      await exhausted.exhaust();
      const elsewhere = await add(session, p1, RIGHT, 0);
      const targets = [
        await add(session, p2, LEFT, 0),
        await add(session, p2, LEFT, 1, strong.id),
        await add(session, p2, LEFT, 2),
        await add(session, p2, RIGHT, 0)
      ];

      await cast(session, 'diretide-frenzy');
      expect(strikers.map(minion => minion.isExhausted)).toEqual([true, true]);
      expect(elsewhere.isExhausted).toBe(false);
      expect(targets.map(minion => minion.isOnBoard)).toEqual([false, true, true, true]);
      expect(targets.slice(1).map(damageTaken)).toEqual([2, 0, 0]);
      // no retaliation
      expect(strikers.map(damageTaken)).toEqual([0, 0]);
    });

    it('is not worth it for the AI without an enemy in front', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, strong.id);
      await add(session, p2, LEFT, 1);
      expect(await evaluatePlay(session, 'diretide-frenzy')).toBeLessThanOrEqual(0);
      await add(session, p2, LEFT, 0);
      await add(session, p1, LEFT, 1, strong.id);
      expect(await evaluatePlay(session, 'diretide-frenzy')).toBeGreaterThan(0);
    });
  });

  describe('Earth Sphere', () => {
    // the influence is reset when the next turn starts: read when the battlefields are scored
    const endTurn = async (session: TestSession) => {
      const { leftBattlefield, rightBattlefield } = session.player1.boardSide;
      const influence: number[][] = [];
      const unsubscribe = session.game.on('battlefield_scored', () => {
        influence.splice(
          0,
          influence.length,
          ...[leftBattlefield, rightBattlefield].map(battlefield => [
            battlefield.commandmentScore,
            battlefield.opponentCommandmentScore
          ])
        );
      });
      await nextTurn(session);
      unsubscribe();
      return influence;
    };

    it('makes the ready allies there steal influence before the battlefields are scored', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await add(session, p1, LEFT, 1);
      const exhausted = await add(session, p1, LEFT, 2);
      await exhausted.exhaust();
      const elsewhere = await add(session, p1, RIGHT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'earth-sphere');
      expect(ally.keywordManager.keywords).toContain(KEYWORDS.CHANNEL);
      expect(exhausted.keywordManager.keywords).toContain(KEYWORDS.CHANNEL);
      for (const minion of [elsewhere, enemy]) {
        expect(minion.keywordManager.keywords).not.toContain(KEYWORDS.CHANNEL);
      }
      await session.player2.boardSide.leftBattlefield.gainScore(3);

      // 3 to 0 without the steals
      expect(await endTurn(session)).toEqual([
        [2, 1],
        [0, 0]
      ]);
      expect(session.player1.victoryPoints).toBe(1);
      expect(session.player2.victoryPoints).toBe(0);
    });

    it('lasts, and steals where the minion is, until it leaves the board', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await cast(session, 'earth-sphere');
      await nextTurn(session);
      await giveInitiativeTo(session, p1);
      await session.move(p1, ally.id, 'base', 0);
      await ally.wakeUp();
      expect(await endTurn(session)).toEqual([]);

      await giveInitiativeTo(session, p1);
      await session.move(p1, ally.id, RIGHT, 0);
      await ally.wakeUp();
      expect((await endTurn(session))[1][0]).toBe(1);

      await recall(ally);
      expect(ally.keywordManager.keywords).not.toContain(KEYWORDS.CHANNEL);
    });

    it('is worth it to the AI only with allies there, which then value staying ready', async () => {
      const session = await start();
      expect(await evaluatePlay(session, 'earth-sphere')).toBeLessThanOrEqual(0);
      const ally = await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'earth-sphere')).toBeGreaterThan(0);

      const evaluateScore = () =>
        session.game.aiEvaluation.evaluate('score', 0, {
          player: session.player1,
          minion: ally
        });
      expect(evaluateScore()).toBe(0);
      await cast(session, 'earth-sphere');
      expect(evaluateScore()).toBeLessThan(0);
    });
  });

  describe('Entropic Gaze', () => {
    it('makes the opponent lose 2 influence there, and both players reserve a card', async () => {
      const session = await start();
      const sides = [session.player1.boardSide, session.player2.boardSide];
      for (const side of sides) {
        side.leftBattlefield.setScore(3);
        side.rightBattlefield.setScore(3);
      }
      const players = [session.player1, session.player2];
      const reserves = () => players.map(player => player.cardManager.reserve.size);
      expect(reserves()).toEqual([0, 0]);

      await cast(session, 'entropic-gaze');
      expect(sides.map(side => side.leftBattlefield.commandmentScore)).toEqual([3, 1]);
      expect(sides.map(side => side.rightBattlefield.commandmentScore)).toEqual([3, 3]);
      expect(reserves()).toEqual([1, 1]);
    });
  });

  describe("Vaath's Brutality", () => {
    it('deals 2 damage to an ally, which scores with its Attack this turn', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, strong.id);
      await cast(session, 'vaaths-brutality', ally);
      expect(damageTaken(ally)).toBe(2);
      expect(ally.commandment).toBe(4);
      // it follows the changes of its Attack
      await cast(session, 'overload', ally);
      expect(ally.commandment).toBe(6);
      await score(session, ally);
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(6);
      await nextTurn(session);
      expect(ally.commandment).toBe(1);
    });

    it('can destroy the ally', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, weak.id);
      await cast(session, 'vaaths-brutality', ally);
      expect(ally.isOnBoard).toBe(false);
      expect(ally.modifiers.has('vaaths-brutality')).toBe(false);
    });

    it('is only worth it for the AI on an ally that survives and can still score', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, weak.id);
      expect(await evaluatePlay(session, 'vaaths-brutality')).toBeLessThan(0);
      const ally = await add(session, p1, LEFT, 1, strong.id);
      session.player2.boardSide.leftBattlefield.setScore(3);
      expect(await evaluatePlay(session, 'vaaths-brutality')).toBeGreaterThan(0);
      await ally.exhaust();
      expect(await evaluatePlay(session, 'vaaths-brutality')).toBeLessThan(0);
    });
  });

  describe('Homeostatic Rebuke', () => {
    const setup = async (ally: number, enemy: number) => {
      const session = await start();
      const sides = [session.player1.boardSide, session.player2.boardSide];
      sides[0].leftBattlefield.setScore(ally);
      sides[1].leftBattlefield.setScore(enemy);
      sides[1].rightBattlefield.setScore(1);
      return {
        session,
        left: () => sides.map(side => side.leftBattlefield.commandmentScore),
        right: () => sides.map(side => side.rightBattlefield.commandmentScore)
      };
    };

    it('ties the influence at the battlefield, whoever is ahead', async () => {
      for (const [ally, enemy] of [
        [2, 5],
        [5, 2],
        [2, 2]
      ]) {
        const { session, left, right } = await setup(ally, enemy);
        await cast(session, 'homeostatic-rebuke');
        expect(left()).toEqual([2, 2]);
        expect(right()).toEqual([0, 1]);
      }
    });

    it('is worth more to the AI the further behind it is', async () => {
      const { session } = await setup(0, 6);
      const value = await evaluatePlay(session, 'homeostatic-rebuke');
      session.player2.boardSide.leftBattlefield.setScore(0);
      session.player2.boardSide.rightBattlefield.setScore(0);
      session.player1.boardSide.leftBattlefield.setScore(3);
      expect(value).toBeGreaterThan(0);
      expect(await evaluatePlay(session, 'homeostatic-rebuke')).toBeLessThanOrEqual(0);
    });
  });

  describe('Bellow', () => {
    it('prevents the enemies there from scoring while an ally there is ready', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const second = await add(session, p1, LEFT, 1);
      const enemy = await add(session, p2, LEFT, 0);
      const elsewhere = await add(session, p2, RIGHT, 0);
      await add(session, p1, RIGHT, 0);
      await cast(session, 'bellow');
      const latecomer = await add(session, p2, 'base', 0);
      await latecomer.moveToSpace(session.getBoardSpace(p2, LEFT, 1));
      const canScore = () =>
        [enemy, latecomer, elsewhere, ally].map(minion => minion.canScore);

      expect(canScore()).toEqual([false, false, true, true]);
      await score(session, second);
      expect(canScore()).toEqual([false, false, true, true]);
      await score(session, ally);
      expect(canScore()).toEqual([true, true, true, false]);
      await ally.wakeUp();
      expect(enemy.canScore).toBe(false);
      await enemy.moveToSpace(session.getBoardSpace(p2, RIGHT, 1));
      expect(enemy.canScore).toBe(true);
    });

    it('ends with the turn', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'bellow');
      expect(enemy.canScore).toBe(false);
      await nextTurn(session);
      expect(enemy.canScore).toBe(true);
      expect(enemy.modifiers.has('bellow-blocked')).toBe(false);
    });

    it('is not held by a Structure', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, 'egg');
      const enemy = await add(session, p2, LEFT, 0);
      expect(await evaluatePlay(session, 'bellow')).toBe(0);
      await cast(session, 'bellow');
      expect(enemy.canScore).toBe(true);
      const ally = await add(session, p1, LEFT, 1);
      expect(enemy.canScore).toBe(false);
      await ally.exhaust();
      expect(enemy.canScore).toBe(true);
    });

    it('is only worth it for the AI with a ready ally to hold the battlefield', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0);
      await add(session, p2, LEFT, 1);
      expect(await evaluatePlay(session, 'bellow')).toBe(0);
      const ally = await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'bellow')).toBeGreaterThan(0);
      await ally.exhaust();
      expect(await evaluatePlay(session, 'bellow')).toBe(0);
    });
  });
});
