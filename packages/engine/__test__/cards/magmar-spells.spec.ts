import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateDamage, evaluateMinionMovementReward } from '../../src/ai/evaluation';
import type { BoardSpace } from '../../src/board/board-space.entity';
import { KEYWORDS } from '../../src/card/card-keywords';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import {
  GAME_PHASES,
  INTERACTION_STATES,
  type InteractionState
} from '../../src/game/game.enums';
import { ShieldModifier } from '../../src/modifier/modifiers/shield.modifier';
import { StunnedModifier } from '../../src/modifier/modifiers/stunned.modifier';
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
      .withBlueprints(filler, weak, strong, caster)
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
    const setup = async () => {
      const session = await start();
      const minion = await add(session, p1, LEFT, 0, caster.id);
      const enemy = await add(session, p2, LEFT, 0);
      await giveInitiativeTo(session, p1);
      expect(whatItCanDo(minion)).toEqual(everything);
      await minion.modifiers.add(new StunnedModifier(session.game, enemy));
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

    it('is removed by damage', async () => {
      const { minion } = await setup();
      await hurt(minion, 1);
      expect(isStunned(minion)).toBe(false);
      expect(minion.keywordManager.keywords).not.toContain(KEYWORDS.STUNNED);
      expect(whatItCanDo(minion)).toEqual(everything);
    });

    it('is not removed by damage that is prevented', async () => {
      const { session, minion } = await setup();
      await minion.modifiers.add(new ShieldModifier(session.game, minion));
      await hurt(minion, 1);
      expect(damageTaken(minion)).toBe(0);
      expect(isStunned(minion)).toBe(true);
    });

    it('still retaliates, and is freed by the attack', async () => {
      const { session, minion, enemy } = await setup();
      await giveInitiativeTo(session, p2);
      await session.dispatch({
        type: 'declareAttack',
        payload: { playerId: p2, attackerId: enemy.id, targetId: minion.id }
      });
      await vi.waitFor(() => expect(damageTaken(minion)).toBe(enemy.atk));
      await vi.waitFor(() => expect(damageTaken(enemy)).toBe(minion.atk));
      expect(isStunned(minion)).toBe(false);
    });

    it('ends with the turn, once', async () => {
      const { session, minion, enemy } = await setup();
      await nextTurn(session);
      expect(isStunned(minion)).toBe(false);

      // the expired one must not take the next one away
      await minion.modifiers.add(new StunnedModifier(session.game, enemy));
      await minion.modifiers.add(new StunnedModifier(session.game, enemy));
      expect(whatItCanDo(minion)).toEqual(nothing);
      await hurt(minion, 1);
      expect(isStunned(minion)).toBe(false);
    });

    it('is not worth ending with a small hit for the AI', async () => {
      const { session, minion, enemy } = await setup();
      const evaluateHit = () =>
        evaluateDamage(session.game, enemy.player, minion, new AbilityDamage(1));
      expect(evaluateHit()).toBeLessThan(0);
      await minion.modifiers.remove(StunnedModifier);
      expect(evaluateHit()).toBeGreaterThan(0);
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
    it('destroys the minions with 3 attack or less, in the bases too', async () => {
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
});
