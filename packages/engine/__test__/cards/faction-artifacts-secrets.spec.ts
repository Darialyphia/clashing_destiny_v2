import { afterEach, describe, expect, it, vi } from 'vitest';
import { AISystem } from '../../src/ai/ai.system';
import type { AnyAbility } from '../../src/card/card-blueprint';
import { CARD_KINDS, CARD_LOCATIONS } from '../../src/card/card.enums';
import { KEYWORDS } from '../../src/card/card-keywords';
import { CardAfterPlayEvent } from '../../src/card/card.events';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { ArtifactCard } from '../../src/card/entities/artifact.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SecretCard } from '../../src/card/entities/secret.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import {
  COMBAT_STEPS,
  GAME_PHASES,
  INTERACTION_STATES,
  SCORING_STEPS
} from '../../src/game/game.enums';
import { getHatchling } from '../../src/card/egg-utils';
import { GAME_EVENTS } from '../../src/game/game.events';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import { BackstabModifier } from '../../src/modifier/modifiers/backstab.modifier';
import { RootedModifier } from '../../src/modifier/modifiers/rooted.modifier';
import { ShieldModifier } from '../../src/modifier/modifiers/shield.modifier';
import { StunnedModifier } from '../../src/modifier/modifiers/stunned.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
const BASE = CARD_LOCATIONS.BASE;
type Zone = typeof LEFT | typeof RIGHT | typeof BASE;

// 3 cmd, 3 atk, 10 hp
const fighter = {
  ...makeTestMinion({ id: 'test-fighter', manaSupply: 2, maxHp: 10 }),
  atk: 3,
  commandment: 3
};
const fragile = {
  ...makeTestMinion({ id: 'test-fragile', manaSupply: 2, maxHp: 3 }),
  atk: 3
};
const weak = makeTestMinion({ id: 'test-weak', manaSupply: 2, maxHp: 2 });

// made for the tests, so that balance changes do not affect them
const costing1 = makeTestMinion({ id: 'test-cost-1', manaSupply: 2, manaCost: 1 });
const costing3 = makeTestMinion({ id: 'test-cost-3', manaSupply: 2, manaCost: 3 });
const costing4 = makeTestMinion({ id: 'test-cost-4', manaSupply: 2, manaCost: 4 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Faction artifacts and secrets', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(fighter, fragile, weak, costing1, costing3, costing4)
      .withConfig({ SHOULD_PAY_MANA: false, CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(fighter.id, 20))
      .withPlayer2Deck(deckOf(fighter.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const add = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: Zone,
    index = 0,
    blueprintId = fighter.id
  ) => session.addMinionToBoard(playerId, blueprintId, zone, index);

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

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

  const nextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    while (session.game.turnSystem.elapsedTurns === turn) {
      await session.pass(session.game.turnSystem.initiativePlayer.id as TestPlayerId);
    }
    await session.waitForSnapshot(isMainPhase);
  };

  const addArtifact = async (session: TestSession, blueprintId: string, index = 3) => {
    const artifact = await session.addCardToHand<ArtifactCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, artifact.id);
    await vi.waitFor(() =>
      expect(session.interaction.state).toBe(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD)
    );
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, BASE, index).id }
    });
    await playing;
    expect(artifact.location).toBe(BASE);
    return artifact;
  };

  const useBoost = async (
    session: TestSession,
    artifact: ArtifactCard,
    target: AnyCard
  ) => {
    await giveInitiativeTo(session, p1);
    const [ability] = artifact.abilityManager.abilities;
    const using = session.useAbility(p1, artifact.id, ability.abilityId);
    await vi.waitFor(() =>
      expect(session.interaction.state).toBe(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD)
    );
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: target.id }
    });
    await using;
  };

  const boost = async (session: TestSession, blueprintId: string, target: MinionCard) => {
    const artifact = await addArtifact(session, blueprintId);
    await useBoost(session, artifact, target);
    return artifact;
  };

  const setSecret = async (session: TestSession, blueprintId: string) => {
    const secret = await session.addCardToHand<SecretCard>(p1, blueprintId);
    await secret.playImmediatelyAt(session.player1.boardSide.leftBattlefield, {
      cards: [],
      spaces: [],
      effect: null
    });
    return secret;
  };

  const expectCombatOver = (session: TestSession) => {
    expect(session.game.combatSystem.state).toBe(COMBAT_STEPS.DECLARE_ATTACKER);
    expect(session.game.combatSystem.attacker).toBe(null);
  };

  describe('boosting a minion', () => {
    it('is Instant, exhausts the artifact and costs 1 durability', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const horn = await boost(session, 'horn-of-the-forsaken', ally);

      expect(ally.atk).toBe(4);
      expect(horn.remainingDurability).toBe(2);
      expect(horn.isExhausted).toBe(true);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('only lasts this turn, and can be used again the next one', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const horn = await boost(session, 'horn-of-the-forsaken', ally);

      await nextTurn(session);
      expect(ally.atk).toBe(3);
      expect(ally.keywordManager.keywords).not.toContain(KEYWORDS.ON_ATTACK);
      await giveInitiativeTo(session, p1);
      expect(horn.canUseAbility('horn-of-the-forsaken-ability')).toBe(true);
    });

    it('stays when the artifact breaks', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const horn = await addArtifact(session, 'horn-of-the-forsaken');
      await horn.loseDurability(2);

      await useBoost(session, horn, ally);

      expect(horn.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(ally.atk).toBe(4);
      await nextTurn(session);
      expect(ally.atk).toBe(3);
    });

    it('does not come back with a minion that left the board', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      await boost(session, 'horn-of-the-forsaken', ally);

      await ally.addToHand();

      expect(ally.atk).toBe(3);
    });

    it('costs nothing when it is cancelled', async () => {
      const session = await start();
      await add(session, p1, LEFT);
      const horn = await addArtifact(session, 'horn-of-the-forsaken');
      await giveInitiativeTo(session, p1);
      const { mana } = session.player1;

      const using = session.useAbility(p1, horn.id, 'horn-of-the-forsaken-ability');
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );
      await session.dispatch({ type: 'cancelInteraction', payload: { playerId: p1 } });
      await using;

      expect(session.interaction.state).toBe(INTERACTION_STATES.IDLE);
      expect(session.player1.mana).toBe(mana);
      expect(horn.isExhausted).toBe(false);
      expect(horn.remainingDurability).toBe(3);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
      expect(horn.canUseAbility('horn-of-the-forsaken-ability')).toBe(true);
    });

    it('pays its mana once the target is chosen', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const horn = await addArtifact(session, 'horn-of-the-forsaken');
      await giveInitiativeTo(session, p1);
      const { mana } = session.player1;

      await useBoost(session, horn, ally);

      expect(session.player1.mana).toBe(mana - 1);
    });

    it('is the only kind of ability described as Instant', () => {
      const abilities = Object.values(CARDS_DICTIONARY).flatMap(blueprint =>
        'abilities' in blueprint ? (blueprint.abilities as AnyAbility[]) : []
      );
      expect(abilities.some(ability => ability.isInstant)).toBe(true);
      for (const { id, isInstant, description } of abilities) {
        expect([id, description.includes('<rt-keyword>Instant</rt-keyword>')]).toEqual([
          id,
          !!isInstant
        ]);
      }
    });
  });

  describe("Dawn's Eye", () => {
    it('gives +2 attack and lets the minion retaliate while exhausted', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await boost(session, 'dawns-eye', ally);
      expect(ally.atk).toBe(5);
      await ally.exhaust();

      await attack(session, enemy, ally);

      expect(enemy.remainingHp).toBe(5);
    });

    it('can be used every turn without losing durability', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const eye = await boost(session, 'dawns-eye', ally);
      await nextTurn(session);
      await useBoost(session, eye, ally);

      expect(ally.atk).toBe(5);
      expect(eye.location).toBe(BASE);
      expect(eye.remainingDurability).toBe(1);
    });
  });

  describe('Staff of Ykir', () => {
    it('returns to the hand once it breaks, and can be played and used again', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const staff = await boost(session, 'staff-of-ykir', ally);
      expect(staff.location).toBe(BASE);
      expect(ally.atk).toBe(5);

      await nextTurn(session);
      await useBoost(session, staff, ally);
      expect(staff.location).toBe(CARD_LOCATIONS.HAND);
      expect(ally.atk).toBe(5);

      staff.removeFromCurrentLocation();
      await staff.playImmediatelyAt(session.getBoardSpace(p1, BASE, 3));
      expect(staff.remainingDurability).toBe(2);
      await useBoost(session, staff, ally);
      expect(ally.atk).toBe(7);

      await nextTurn(session);
      expect(ally.atk).toBe(3);
    });
  });

  describe('Arclyte Regalia', () => {
    it('gives +1/+2/+0 and Tough 1, against every damage', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      await boost(session, 'arclyte-regalia', ally);
      expect(ally.commandment).toBe(4);
      expect(ally.atk).toBe(5);

      await ally.takeDamage(ally, new AbilityDamage(3));
      expect(ally.remainingHp).toBe(8);
      await ally.takeDamage(ally, new AbilityDamage(3));
      expect(ally.remainingHp).toBe(6);
    });

    it("adds up with the minion's own Tough, and leaves it when it ends", async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, 'phalanxar');
      const damageTaken = () => new AbilityDamage(10).getFinalAmount(ally);
      const before = damageTaken();
      expect(before).toBeLessThan(10);

      await boost(session, 'arclyte-regalia', ally);
      expect(damageTaken()).toBe(before - 1);

      await nextTurn(session);
      expect(damageTaken()).toBe(before);
    });

    it('ends with the turn, even from the base', async () => {
      const session = await start();
      const ally = await add(session, p1, BASE);
      await boost(session, 'arclyte-regalia', ally);

      await nextTurn(session);
      await ally.takeDamage(ally, new AbilityDamage(3));

      expect(ally.commandment).toBe(3);
      expect(ally.atk).toBe(3);
      expect(ally.remainingHp).toBe(7);
    });
  });

  describe('Cyclone Mask', () => {
    const ABILITY = 'cyclone-mask-ability';

    const waitForState = (
      session: TestSession,
      state: (typeof INTERACTION_STATES)[keyof typeof INTERACTION_STATES]
    ) =>
      vi.waitFor(() => {
        expect(session.interaction.state).toBe(state);
        // the state changes slightly before the game accepts an answer
        expect(session.game.inputSystem.isPaused).toBe(true);
      });

    const selectMinion = async (session: TestSession, minion: MinionCard) => {
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: p1, cardId: minion.id }
      });
    };

    const selectSpace = async (
      session: TestSession,
      owner: TestPlayerId,
      zone: Zone,
      index: number
    ) => {
      await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(owner, zone, index).id }
      });
    };

    it('moves an ally then an enemy, losing 1 durability and the initiative', async () => {
      const session = await start();
      const ally = await add(session, p1, BASE);
      const enemy = await add(session, p2, LEFT);
      const mask = await addArtifact(session, 'cycloneMask');
      await giveInitiativeTo(session, p1);

      const using = session.useAbility(p1, mask.id, ABILITY);
      await selectMinion(session, ally);
      await selectSpace(session, p1, RIGHT, 0);
      await selectMinion(session, enemy);
      await selectSpace(session, p2, BASE, 1);
      await using;

      expect(ally.location).toBe(RIGHT);
      expect(enemy.location).toBe(BASE);
      expect(mask.remainingDurability).toBe(2);
      expect(mask.isExhausted).toBe(true);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p2);
    });

    it('does nothing and costs nothing when cancelled halfway', async () => {
      const session = await start();
      const ally = await add(session, p1, BASE);
      await add(session, p2, LEFT);
      const mask = await addArtifact(session, 'cycloneMask');
      await giveInitiativeTo(session, p1);

      const using = session.useAbility(p1, mask.id, ABILITY);
      await selectMinion(session, ally);
      await selectSpace(session, p1, RIGHT, 0);
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await session.game.interaction
        .getContext<typeof INTERACTION_STATES.SELECTING_CARDS_ON_BOARD>()
        .ctx.cancel(session.player1);
      await using;

      expect(ally.location).toBe(BASE);
      expect(mask.remainingDurability).toBe(3);
      expect(mask.isExhausted).toBe(false);
    });

    it('makes the AI send a ready enemy back to its base', async () => {
      const session = await start();
      const ally = await add(session, p1, BASE);
      const enemy = await add(session, p2, LEFT);
      const mask = await addArtifact(session, 'cycloneMask');
      await giveInitiativeTo(session, p1);

      const ai = new AISystem(session.game, p1);
      const using = session.useAbility(p1, mask.id, ABILITY);
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await ai.playBestMove();
      await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await ai.playBestMove();
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await ai.playBestMove();
      await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await ai.playBestMove();
      await using;

      expect(ally.location).not.toBe(BASE);
      expect(enemy.location).toBe(BASE);
    });

    it('needs both an ally and an enemy that can move', async () => {
      const session = await start();
      await add(session, p1, BASE);
      const mask = await addArtifact(session, 'cycloneMask');
      await giveInitiativeTo(session, p1);
      expect(mask.canUseAbility(ABILITY)).toBe(false);

      await add(session, p2, LEFT);
      expect(mask.canUseAbility(ABILITY)).toBe(true);
    });
  });

  describe('Bloodrage Mask', () => {
    it('damages the minions there when its player plays a spell this turn', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const elsewhere = await add(session, p2, RIGHT);
      await boost(session, 'bloodrageMask', ally);
      const spell = await session.addCardToHand<SpellCard>(p1, 'aegisBarrier');
      const playSpell = () =>
        session.game.emit(
          GAME_EVENTS.CARD_AFTER_PLAY,
          new CardAfterPlayEvent({ card: spell })
        );

      await playSpell();
      expect([ally, enemy, elsewhere].map(minion => minion.remainingHp)).toEqual([
        9, 9, 10
      ]);

      await nextTurn(session);
      await playSpell();
      expect(enemy.remainingHp).toBe(9);
    });
  });

  describe('Ornate Hiogi', () => {
    const castSpell = async (session: TestSession, playerId: TestPlayerId) => {
      const target = session
        .getPlayer(playerId)
        .minions.find(minion => minion.location === LEFT)!;
      const spell = await session.addCardToHand<SpellCard>(playerId, 'aegisBarrier');
      await giveInitiativeTo(session, playerId);
      const playing = session.declarePlay(playerId, spell.id);
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId, cardId: target.id }
      });
      await playing;
      expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    };

    it('reserves a card for the first spell of each turn, until it breaks', async () => {
      const session = await start();
      await add(session, p1, LEFT);
      const hiogi = await addArtifact(session, 'ornate-hiogi');

      await castSpell(session, p1);
      expect(session.getCardsInReserve(p1)).toHaveLength(1);
      expect(hiogi.remainingDurability).toBe(1);

      await castSpell(session, p1);
      expect(session.getCardsInReserve(p1)).toHaveLength(1);
      expect(hiogi.remainingDurability).toBe(1);

      await nextTurn(session);
      await castSpell(session, p1);
      expect(session.getCardsInReserve(p1)).toHaveLength(1);
      expect(hiogi.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('ignores the spells of the opponent', async () => {
      const session = await start();
      await add(session, p2, LEFT);
      const hiogi = await addArtifact(session, 'ornate-hiogi');

      await castSpell(session, p2);

      expect(session.getCardsInReserve(p1)).toHaveLength(0);
      expect(hiogi.remainingDurability).toBe(2);
    });

    it('is only worth playing for the AI with spells in hand', async () => {
      const session = await start();
      const hiogi = await session.addCardToHand<ArtifactCard>(p1, 'ornate-hiogi');
      const shouldPlay = () => hiogi.blueprint.aiHints.shouldPlay(session.game, hiogi);
      expect(shouldPlay()).toBe(0);

      await session.addCardToHand(p1, 'aegisBarrier');
      expect(shouldPlay()).toBeGreaterThan(0);
    });
  });

  describe('Hexblade', () => {
    it('weakens the defender before it retaliates', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await boost(session, 'hexblade', ally);

      await attack(session, ally, enemy);

      expect([enemy.commandment, enemy.atk, enemy.maxHp]).toEqual([1, 1, 10]);
      expect(enemy.remainingHp).toBe(6);
      expect(ally.remainingHp).toBe(9);
    });

    it('keeps the debuff on later turns, and stacks it without going below 0', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const blade = await boost(session, 'hexblade', ally);
      await attack(session, ally, enemy);

      await nextTurn(session);
      expect(enemy.atk).toBe(1);
      await useBoost(session, blade, ally);
      await attack(session, ally, enemy);

      expect([enemy.commandment, enemy.atk]).toEqual([0, 0]);
    });

    it('does nothing when the boosted minion defends', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await boost(session, 'hexblade', ally);

      await attack(session, enemy, ally);

      expect(enemy.atk).toBe(3);
      expect(ally.remainingHp).toBe(7);
    });
  });

  describe('Horn of the Forsaken', () => {
    const getWraithlings = (session: TestSession) =>
      session.player1.minions.filter(minion => minion.blueprintId === 'wraithling');

    it('summons a ready Wraithling next to the attacker', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await boost(session, 'horn-of-the-forsaken', ally);
      expect(ally.atk).toBe(4);

      await attack(session, ally, enemy);

      const wraithlings = getWraithlings(session);
      expect(wraithlings.map(minion => minion.location)).toEqual([LEFT]);
      expect(wraithlings[0].isExhausted).toBe(false);
      expect(enemy.remainingHp).toBe(6);
    });

    it('summons nothing without an empty space there', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const { spaces } = session.player1.boardSide.leftBattlefield;
      for (let i = 1; i < spaces.length; i++) await add(session, p1, LEFT, i);
      const enemy = await add(session, p2, LEFT);
      await boost(session, 'horn-of-the-forsaken', ally);

      await attack(session, ally, enemy);

      expect(getWraithlings(session)).toEqual([]);
      expect(enemy.remainingHp).toBe(6);
    });
  });

  describe('Spectral Blade', () => {
    const setup = async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      await boost(session, 'spectral-blade', ally);
      const { leftBattlefield } = session.player2.boardSide;
      await leftBattlefield.gainScore(2);
      const getInfluence = () => [
        session.player1.boardSide.leftBattlefield.commandmentScore,
        leftBattlefield.commandmentScore
      ];
      return { session, ally, enemy, getInfluence };
    };

    it('steals influence when the boosted minion kills by attacking', async () => {
      const { session, ally, enemy, getInfluence } = await setup();
      expect(ally.atk).toBe(5);

      await attack(session, ally, enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getInfluence()).toEqual([1, 1]);
    });

    it('steals nothing when it kills by retaliating', async () => {
      const { session, ally, enemy, getInfluence } = await setup();

      await attack(session, enemy, ally);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getInfluence()).toEqual([0, 2]);
    });

    it('steals influence when the boosted minion kills by an effect', async () => {
      const { ally, enemy, getInfluence } = await setup();

      await enemy.takeDamage(ally, new AbilityDamage(3));

      expect(getInfluence()).toEqual([1, 1]);
    });

    it('steals nothing when the target survives', async () => {
      const { session, ally, getInfluence } = await setup();
      const survivor = await add(session, p2, LEFT, 1);

      await attack(session, ally, survivor);

      expect(getInfluence()).toEqual([0, 2]);
    });
  });

  describe('On Kill', () => {
    it.each([
      { how: 'attacking', reserved: 1 },
      { how: 'retaliating', reserved: 0 }
    ])('Reaper of the Nine Moons reserves $reserved card when $how', async test => {
      const session = await start();
      const reaper = await add(session, p1, LEFT, 0, 'reaper-of-the-nine-moons');
      const enemy = await add(session, p2, LEFT, 0, fragile.id);

      if (test.how === 'attacking') await attack(session, reaper, enemy);
      else await attack(session, enemy, reaper);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.getCardsInReserve(p1)).toHaveLength(test.reserved);
    });
  });

  describe('Soul Grimoire', () => {
    const abilityId = 'soul-grimoire-ability';
    const addToDiscardPile = async (session: TestSession, blueprintId: string) => {
      const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
      await card.discard();
      return card;
    };

    it('reserves a minion costing up to 2 more than the destroyed one', async () => {
      const session = await start();
      const sacrificed = await add(session, p1, BASE, 0, costing1.id);
      const cost3 = await addToDiscardPile(session, costing3.id);
      const cost4 = await addToDiscardPile(session, costing4.id);
      const grimoire = await addArtifact(session, 'soul-grimoire');
      await giveInitiativeTo(session, p1);

      const using = session.useAbility(p1, grimoire.id, abilityId);
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: p1, cardId: sacrificed.id }
      });
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(INTERACTION_STATES.CHOOSING_CARDS)
      );
      const { ctx } = session.game.interaction.getContext<'choosing_cards'>();
      expect(ctx.getChoices(session.player1).map(choice => choice.card.id)).toEqual([
        cost3.id
      ]);
      await session.chooseCards(p1, [0]);
      await using;

      expect(sacrificed.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(cost3.location).toBe(CARD_LOCATIONS.RESERVE);
      expect(cost4.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(grimoire.remainingDurability).toBe(2);
      expect(grimoire.isExhausted).toBe(true);
    });

    it('needs an ally to destroy and a cheap enough minion to reserve', async () => {
      const session = await start();
      const grimoire = await addArtifact(session, 'soul-grimoire');
      await giveInitiativeTo(session, p1);
      await add(session, p1, BASE, 0, costing1.id);
      expect(grimoire.canUseAbility(abilityId)).toBe(false);

      await addToDiscardPile(session, costing4.id);
      expect(grimoire.canUseAbility(abilityId)).toBe(false);

      await addToDiscardPile(session, costing3.id);
      expect(grimoire.canUseAbility(abilityId)).toBe(true);
    });
  });

  describe('Adamantine Claws', () => {
    const getInfluence = (session: TestSession) =>
      session.player1.boardSide.leftBattlefield.commandmentScore;

    it('gains influence and restores its durability when the minion kills', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      const claws = await boost(session, 'adamantine-claws', ally);
      expect(ally.atk).toBe(4);
      expect(claws.remainingDurability).toBe(1);

      await attack(session, ally, enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getInfluence(session)).toBe(1);
      expect(claws.remainingDurability).toBe(2);
    });

    it('gives nothing when the target survives, nor the next turn', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const survivor = await add(session, p2, LEFT);
      const claws = await boost(session, 'adamantine-claws', ally);
      await attack(session, ally, survivor);
      expect(getInfluence(session)).toBe(0);
      expect(claws.remainingDurability).toBe(1);

      await nextTurn(session);
      expect(ally.atk).toBe(3);
      const enemy = await add(session, p2, LEFT, 1, fragile.id);
      await attack(session, ally, enemy);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getInfluence(session)).toBe(0);
      expect(claws.remainingDurability).toBe(1);
    });

    it('does not come back once broken, but the minion still gains influence', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      const claws = await addArtifact(session, 'adamantine-claws');
      await claws.loseDurability(1);
      await useBoost(session, claws, ally);
      expect(claws.location).toBe(CARD_LOCATIONS.DISCARD_PILE);

      await attack(session, ally, enemy);

      expect(getInfluence(session)).toBe(1);
      expect(claws.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('adds up with another one', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      const claws = await boost(session, 'adamantine-claws', ally);
      const other = await addArtifact(session, 'adamantine-claws', 4);
      await useBoost(session, other, ally);
      expect(ally.atk).toBe(5);

      await attack(session, ally, enemy);

      expect(getInfluence(session)).toBe(2);
      expect([claws, other].map(card => card.remainingDurability)).toEqual([2, 2]);
    });
  });

  describe('Godhammer', () => {
    const getEggs = (session: TestSession) =>
      session.player1.minions.filter(minion => minion.blueprintId === 'egg');

    const setup = async (victimId = fragile.id) => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const victim = await add(session, p2, LEFT, 0, victimId);
      await boost(session, 'godhammer', ally);
      return { session, ally, victim };
    };

    it('lays an Egg of the destroyed minion, hatching for its owner', async () => {
      const { session, ally, victim } = await setup();
      expect(ally.atk).toBe(5);

      await attack(session, ally, victim);

      expect(victim.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getEggs(session).map(egg => egg.location)).toEqual([LEFT]);

      await nextTurn(session);
      expect(getEggs(session)).toEqual([]);
      const hatchlings = session.player1.minions.filter(
        minion => minion.blueprintId === fragile.id
      );
      expect(hatchlings).toHaveLength(1);
      expect(hatchlings[0].isExhausted).toBe(false);
      expect(hatchlings[0].remainingHp).toBe(3);
    });

    it('lays an Egg of the same minion when it destroys an Egg', async () => {
      const { session, ally, victim } = await setup('young-silithar');
      await victim.destroy(victim);
      const [enemyEgg] = session.player2.minions;
      expect(enemyEgg.blueprintId).toBe('egg');

      await attack(session, ally, enemyEgg);

      const [egg] = getEggs(session);
      expect(getHatchling(egg)?.id).toBe('young-silithar');
    });

    it('lays nothing when it kills by retaliating', async () => {
      const { session, ally, victim } = await setup();

      await attack(session, victim, ally);

      expect(victim.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getEggs(session)).toEqual([]);
    });

    it('still lays an Egg when using it broke it', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const victim = await add(session, p2, LEFT, 0, fragile.id);
      const hammer = await addArtifact(session, 'godhammer');
      await hammer.loseDurability(1);
      await useBoost(session, hammer, ally);
      expect(hammer.location).toBe(CARD_LOCATIONS.DISCARD_PILE);

      await attack(session, ally, victim);

      expect(getEggs(session)).toHaveLength(1);
    });

    it('makes the AI value the kills that lay an Egg', async () => {
      const { session, ally, victim } = await setup();
      const evaluateAttack = () =>
        session.game.aiEvaluation.evaluate('attack', 0, {
          player: session.player1,
          attacker: ally,
          target: victim
        });
      expect(evaluateAttack()).toBeGreaterThan(0);

      await nextTurn(session);
      expect(evaluateAttack()).toBe(0);
    });
  });

  it.each(['dynasty-standard', 'soul-grimoire', 'rage-reactor'])(
    'readies %s at the start of the turn',
    async blueprintId => {
      const session = await start();
      const artifact = await addArtifact(session, blueprintId);
      await artifact.exhaust();

      await nextTurn(session);

      expect(artifact.isExhausted).toBe(false);
    }
  );

  describe('Dynasty Standard', () => {
    const rally = async (session: TestSession) => {
      const standard = await addArtifact(session, 'dynasty-standard');
      const { player1, player2 } = session;
      const location = (player1.boardSide.leftBattlefield.locationCard ??
        player2.boardSide.leftBattlefield.locationCard)!;
      await useBoost(session, standard, location);
      return { standard, location };
    };

    it('buffs the allies there for the turn, those that arrive later included', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const elsewhere = await add(session, p1, RIGHT);
      const late = await add(session, p1, BASE, 0);
      const { standard, location } = await rally(session);
      expect(late.atk).toBe(3);
      await giveInitiativeTo(session, p1);
      await session.dispatch({
        type: 'move',
        payload: { playerId: p1, cardId: late.id, zone: LEFT, index: 1 }
      });

      expect(standard.remainingDurability).toBe(1);
      expect(location.modifiers.list.map(({ modifierType }) => modifierType)).toContain(
        'dynasty-standard'
      );
      expect(ally.atk).toBe(5);
      expect(late.atk).toBe(5);
      expect(enemy.atk).toBe(3);
      expect(elsewhere.atk).toBe(3);

      await nextTurn(session);
      expect(ally.atk).toBe(3);
      expect(late.atk).toBe(3);
    });

    it('stays at the battlefield when Locations are swapped', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const elsewhere = await add(session, p1, RIGHT);
      const walker = await add(session, p1, BASE, 0, 'rift-walker');
      await rally(session);

      await giveInitiativeTo(session, p1);
      await session.dispatch({
        type: 'move',
        payload: { playerId: p1, cardId: walker.id, zone: RIGHT, index: 1 }
      });
      expect(walker.location).toBe(RIGHT);
      expect(ally.atk).toBe(5);
      expect(elsewhere.atk).toBe(3);
    });
  });

  describe('Rage Reactor', () => {
    const abilityId = 'rage-reactor-ability';
    const overheat = async (session: TestSession, reactor: ArtifactCard) => {
      await giveInitiativeTo(session, p1);
      const using = session.useAbility(p1, reactor.id, abilityId);
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(p1, LEFT, 0).id }
      });
      await using;
    };

    it('damages every minion there and gives mana for the surviving allies', async () => {
      const session = await start();
      const survivor = await add(session, p1, LEFT);
      const shielded = await add(session, p1, LEFT, 1);
      await shielded.modifiers.add(new ShieldModifier(session.game, shielded));
      const dying = await add(session, p1, LEFT, 2, fragile.id);
      await dying.takeDamage(dying, new AbilityDamage(2));
      const enemy = await add(session, p2, LEFT);
      const elsewhere = await add(session, p1, RIGHT);
      const reactor = await addArtifact(session, 'rage-reactor');
      const { mana } = session.player1;
      const gainMana = vi.spyOn(session.player1, 'gainMana');

      await overheat(session, reactor);

      expect(survivor.remainingHp).toBe(9);
      expect(shielded.remainingHp).toBe(10);
      expect(dying.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(enemy.remainingHp).toBe(9);
      expect(elsewhere.remainingHp).toBe(10);
      // it costs 1 mana, given back by the only ally that was damaged and survived
      expect(gainMana.mock.calls).toEqual([[1]]);
      expect(session.player1.mana).toBe(mana);
      expect(reactor.remainingDurability).toBe(2);
      expect(reactor.isExhausted).toBe(true);
    });

    it('needs a minion at a battlefield, and is destroyed after 3 uses', async () => {
      const session = await start();
      const reactor = await addArtifact(session, 'rage-reactor');
      await giveInitiativeTo(session, p1);
      expect(reactor.canUseAbility(abilityId)).toBe(false);

      await add(session, p1, LEFT);
      expect(reactor.canUseAbility(abilityId)).toBe(true);

      for (let i = 0; i < 3; i++) {
        await overheat(session, reactor);
        await nextTurn(session);
      }
      expect(reactor.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });
  });

  describe('Prism Barrier', () => {
    it('shields the attacked ally from that attack', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const secret = await setSecret(session, 'prism-barrier');

      await attack(session, enemy, ally);

      expect(ally.remainingHp).toBe(10);
      expect(enemy.remainingHp).toBe(7);
      expect(ally.modifiers.has(ShieldModifier)).toBe(false);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('ignores attacks at the other battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, RIGHT);
      const enemy = await add(session, p2, RIGHT);
      const secret = await setSecret(session, 'prism-barrier');

      await attack(session, enemy, ally);

      expect(ally.remainingHp).toBe(7);
      expect(secret.location).toBe(LEFT);
    });
  });

  describe('Cobra Strike', () => {
    const score = async (session: TestSession, minion: MinionCard) => {
      const playerId = minion.player.id as TestPlayerId;
      await giveInitiativeTo(session, playerId);
      await session.dispatch({
        type: 'score',
        payload: { playerId, minionId: minion.id }
      });
    };
    const getInfluence = (session: TestSession, playerId: TestPlayerId) =>
      session.getPlayer(playerId).boardSide.leftBattlefield.commandmentScore;

    it('damages an enemy scoring there, which still scores if it survives', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT);
      const secret = await setSecret(session, 'cobra-strike');

      await score(session, enemy);

      expect(enemy.remainingHp).toBe(7);
      expect(getInfluence(session, p2)).toBe(3);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('prevents the score when it destroys the enemy', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT);
      await enemy.takeDamage(enemy, new AbilityDamage(7));
      await setSecret(session, 'cobra-strike');

      await score(session, enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getInfluence(session, p2)).toBe(0);
      expect(session.game.scoringSystem.state).toBe(SCORING_STEPS.DECLARE_SCORING);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('ignores its owner scoring, attacks, and the other battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const attacker = await add(session, p2, LEFT);
      const elsewhere = await add(session, p2, RIGHT);
      const secret = await setSecret(session, 'cobra-strike');

      await score(session, ally);
      await attack(session, attacker, ally);
      await nextTurn(session);
      await score(session, elsewhere);

      expect(secret.location).toBe(LEFT);
      expect(elsewhere.remainingHp).toBe(10);
    });

    it('is worth placing for the AI where an enemy is, even without an ally', async () => {
      const session = await start();
      await add(session, p2, LEFT);
      const secret = await session.addCardToHand<SecretCard>(p1, 'cobra-strike');
      const valueAt = (zone: typeof LEFT | typeof RIGHT) =>
        secret.blueprint.aiHints.shouldPlaceAt(session.game, secret, zone);

      expect(valueAt(LEFT)).toBeGreaterThan(0);
      expect(valueAt(RIGHT)).toBe(0);
    });
  });

  describe('Obscuring Blow', () => {
    it('moves the picked ally to the battlefield, readies it and gives it Backstab', async () => {
      const session = await start();
      const waitForChoice = (state: string) =>
        vi.waitFor(() => {
          expect(session.interaction.state).toBe(state);
          expect(session.game.inputSystem.isPaused).toBe(true);
        });
      const secret = await setSecret(session, 'obscuring-blow');
      const ally = await add(session, p1, BASE);
      await add(session, p1, BASE, 1);
      const enemy = await add(session, p2, LEFT);
      await ally.exhaust();
      await giveInitiativeTo(session, p2);

      const scoring = session.dispatch({
        type: 'score',
        payload: { playerId: p2, minionId: enemy.id }
      });
      await waitForChoice(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: p1, cardId: ally.id }
      });
      await waitForChoice(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(p1, LEFT, 0).id }
      });
      await scoring;

      expect(ally.location).toBe(LEFT);
      expect(ally.isExhausted).toBe(false);
      expect(ally.modifiers.has(BackstabModifier)).toBe(true);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.game.scoringSystem.state).toBe(SCORING_STEPS.DECLARE_SCORING);
    });
  });

  describe('Astral Phasing', () => {
    it('cancels the attack, and moves the ally to base ready', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await ally.exhaust();
      const secret = await setSecret(session, 'astral-phasing');

      await attack(session, enemy, ally);

      expect(ally.location).toBe(BASE);
      expect(ally.isExhausted).toBe(false);
      expect(ally.remainingHp).toBe(10);
      expect(enemy.remainingHp).toBe(10);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expectCombatOver(session);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('stays hidden when the ally cannot move', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await ally.modifiers.add(new RootedModifier(session.game, enemy));
      const secret = await setSecret(session, 'astral-phasing');

      await attack(session, enemy, ally);

      expect(secret.location).toBe(LEFT);
      expect(ally.remainingHp).toBe(7);
    });
  });

  describe('Betrayal', () => {
    const chooseVictim = async (
      session: TestSession,
      attacking: Promise<void>,
      victim: MinionCard
    ) => {
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: p1, cardId: victim.id }
      });
      await attacking;
    };

    it('makes the attacker fight another enemy there instead', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const victim = await add(session, p2, LEFT, 1);
      const secret = await setSecret(session, 'betrayal');

      await giveInitiativeTo(session, p2);
      await chooseVictim(session, attack(session, enemy, ally), victim);

      expect(ally.remainingHp).toBe(10);
      expect(victim.remainingHp).toBe(7);
      expect(enemy.remainingHp).toBe(7);
      expect(enemy.isExhausted).toBe(true);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expectCombatOver(session);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('can destroy the other enemy', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const victim = await add(session, p2, LEFT, 1, fragile.id);
      await setSecret(session, 'betrayal');

      await giveInitiativeTo(session, p2);
      await chooseVictim(session, attack(session, enemy, ally), victim);

      expect(victim.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expectCombatOver(session);
    });

    it('stays hidden when the attacker is alone there', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await add(session, p2, RIGHT);
      const secret = await setSecret(session, 'betrayal');

      await attack(session, enemy, ally);

      expect(secret.location).toBe(LEFT);
      expect(ally.remainingHp).toBe(7);
    });
  });

  describe('Punish', () => {
    it.each(['attacking', 'retaliating'])(
      'destroys an enemy that kills an ally by %s',
      async how => {
        const session = await start();
        const ally = await add(session, p1, LEFT, 0, fragile.id);
        const enemy = await add(session, p2, LEFT);
        const secret = await setSecret(session, 'punish');

        if (how === 'attacking') await attack(session, enemy, ally);
        else await attack(session, ally, enemy);

        expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
        expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
        expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
        expectCombatOver(session);
      }
    );

    it.each(['attacking', 'retaliating'])(
      'stays hidden when the enemy dies in the same combat, %s',
      async how => {
        const session = await start();
        const ally = await add(session, p1, LEFT, 0, fragile.id);
        const enemy = await add(session, p2, LEFT, 0, fragile.id);
        const secret = await setSecret(session, 'punish');

        if (how === 'attacking') await attack(session, enemy, ally);
        else await attack(session, ally, enemy);

        expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
        expect(secret.location).toBe(LEFT);
      }
    );

    it('ignores allies destroyed outside of combat', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const secret = await setSecret(session, 'punish');

      await ally.destroy(enemy);

      expect(secret.location).toBe(LEFT);
      expect(enemy.location).toBe(LEFT);
    });
  });

  describe('Choking Tendrils', () => {
    it('exhausts an enemy moving there and makes it Vulnerable', async () => {
      const session = await start();
      const enemy = await add(session, p2, BASE);
      const secret = await setSecret(session, 'choking-tendrils');
      await giveInitiativeTo(session, p2);

      await session.move(p2, enemy.id, LEFT, 0);

      expect(enemy.isExhausted).toBe(true);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      await enemy.takeDamage(enemy, new AbilityDamage(2));
      expect(enemy.remainingHp).toBe(7);
    });

    it('ignores enemies moving to the other battlefield', async () => {
      const session = await start();
      const enemy = await add(session, p2, BASE);
      const secret = await setSecret(session, 'choking-tendrils');
      await giveInitiativeTo(session, p2);

      await session.move(p2, enemy.id, RIGHT, 0);

      expect(enemy.isExhausted).toBe(false);
      expect(secret.location).toBe(LEFT);
    });

    it('is worth playing for the AI only with an enemy to catch', async () => {
      const session = await start();
      const secret = await session.addCardToHand<SecretCard>(p1, 'choking-tendrils');
      const shouldPlay = () => secret.blueprint.aiHints.shouldPlay(session.game, secret);
      expect(shouldPlay()).toBe(0);

      await add(session, p2, BASE);
      expect(shouldPlay()).toBeGreaterThan(0);
    });
  });

  describe('Mana Burn', () => {
    const score = async (session: TestSession, minion: MinionCard) => {
      const playerId = minion.player.id as TestPlayerId;
      await giveInitiativeTo(session, playerId);
      await session.dispatch({
        type: 'score',
        payload: { playerId, minionId: minion.id }
      });
    };

    it.each([
      { mana: 8, left: 6, hp: 8 },
      { mana: 1, left: 0, hp: 9 }
    ])(
      'burns up to 2 of the $mana mana left, and deals that much damage',
      async ({ mana, left, hp }) => {
        const session = await start();
        const enemy = await add(session, p2, LEFT);
        const secret = await setSecret(session, 'mana-burn');
        session.player2.manaManager.set(mana);

        await score(session, enemy);

        expect(session.player2.mana).toBe(left);
        expect(enemy.remainingHp).toBe(hp);
        expect(session.player2.boardSide.leftBattlefield.commandmentScore).toBe(3);
        expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      }
    );

    it('can destroy the enemy, which has scored by then', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      await enemy.takeDamage(enemy, new AbilityDamage(1));
      await setSecret(session, 'mana-burn');
      session.player2.manaManager.set(5);

      await score(session, enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.game.scoringSystem.state).toBe(SCORING_STEPS.DECLARE_SCORING);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('stays hidden when the opponent has no mana left, or scores elsewhere', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT);
      const elsewhere = await add(session, p2, RIGHT);
      const secret = await setSecret(session, 'mana-burn');

      session.player2.manaManager.set(5);
      await score(session, elsewhere);
      expect(session.player2.mana).toBe(5);

      session.player2.manaManager.set(0);
      await score(session, enemy);

      expect(secret.location).toBe(LEFT);
      expect(enemy.remainingHp).toBe(10);
    });

    it('is worth placing for the AI where an enemy is, while its owner has mana', async () => {
      const session = await start();
      await add(session, p2, LEFT);
      const secret = await session.addCardToHand<SecretCard>(p1, 'mana-burn');
      const valueAt = (zone: typeof LEFT | typeof RIGHT) =>
        secret.blueprint.aiHints.shouldPlaceAt(session.game, secret, zone);

      session.player2.manaManager.set(3);
      expect(valueAt(LEFT)).toBeGreaterThan(0);
      expect(valueAt(RIGHT)).toBe(0);

      session.player2.manaManager.set(0);
      expect(valueAt(LEFT)).toBe(0);
    });
  });

  describe('Mind Steal', () => {
    const playMinion = async (
      session: TestSession,
      playerId: TestPlayerId,
      index = 0,
      blueprintId = fragile.id
    ) => {
      const minion = await session.addCardToHand<MinionCard>(playerId, blueprintId);
      await giveInitiativeTo(session, playerId);
      const playing = session.declarePlay(playerId, minion.id);
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId, id: session.getBoardSpace(playerId, BASE, index).id }
      });
      await playing;
      expect(minion.location).toBe(BASE);
      return minion;
    };
    const getCopies = (session: TestSession) =>
      session.player1.cardManager.hand.filter(card => card.blueprintId === fragile.id);

    it('adds a copy of the card the opponent plays to the hand', async () => {
      const session = await start();
      const secret = await setSecret(session, 'mind-steal');

      const played = await playMinion(session, p2);

      const [copy, ...others] = getCopies(session);
      expect(others).toHaveLength(0);
      expect(copy.id).not.toBe(played.id);
      expect(copy.player.id).toBe(p1);
      expect(played.player.id).toBe(p2);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('only triggers once', async () => {
      const session = await start();
      await setSecret(session, 'mind-steal');

      await playMinion(session, p2);
      await playMinion(session, p2, 1);

      expect(getCopies(session)).toHaveLength(1);
    });

    it('ignores the cards of its owner, and Locations coming into play', async () => {
      const session = await start();
      const secret = await setSecret(session, 'mind-steal');

      await playMinion(session, p1);
      const location = session.game.cardSystem
        .getAllCardsInPlay()
        .find(card => card.kind === CARD_KINDS.LOCATION && card.player.id === p2);
      if (!location) throw new Error('player 2 has no Location in play');
      await session.game.emit(
        GAME_EVENTS.CARD_AFTER_PLAY,
        new CardAfterPlayEvent({ card: location })
      );

      expect(secret.location).toBe(LEFT);
    });

    it('stays hidden while the hand is full', async () => {
      const session = await start();
      const secret = await setSecret(session, 'mind-steal');
      while (!session.player1.cardManager.isHandFull) {
        await session.addCardToHand(p1, fighter.id);
      }

      await playMinion(session, p2);

      expect(secret.location).toBe(LEFT);
      expect(getCopies(session)).toHaveLength(0);
    });
  });

  describe('Predation', () => {
    const moveInto = async (
      session: TestSession,
      enemy: MinionCard,
      attacker: MinionCard
    ) => {
      await giveInitiativeTo(session, p2);
      const moving = session.move(p2, enemy.id, LEFT, 0);
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: p1, cardId: attacker.id }
      });
      await moving;
    };

    it('makes the chosen ally attack: the enemy retaliates, the ally is exhausted', async () => {
      const session = await start();
      const other = await add(session, p1, LEFT);
      const ally = await add(session, p1, LEFT, 1);
      const enemy = await add(session, p2, BASE);
      const secret = await setSecret(session, 'predation');

      await moveInto(session, enemy, ally);

      expect(enemy.remainingHp).toBe(7);
      expect(enemy.isExhausted).toBe(false);
      expect(ally.remainingHp).toBe(7);
      expect(ally.isExhausted).toBe(true);
      expect(other.remainingHp).toBe(10);
      expect(other.isExhausted).toBe(false);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      // the enemy survived
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
      expectCombatOver(session);
    });

    it('hands the initiative over once, for the move', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, BASE);
      await setSecret(session, 'predation');

      await moveInto(session, enemy, ally);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);

      // the attacks declared afterwards hand it over as usual
      await ally.wakeUp();
      await attack(session, ally, enemy);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p2);
    });

    it('can destroy both minions, and still gains influence', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, fragile.id);
      const enemy = await add(session, p2, BASE, 0, fragile.id);
      await setSecret(session, 'predation');

      await moveInto(session, enemy, ally);

      expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(1);
      expectCombatOver(session);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('stays hidden without a ready ally there, or when moving elsewhere', async () => {
      const session = await start();
      await add(session, p1, RIGHT);
      const exhausted = await add(session, p1, LEFT);
      await exhausted.exhaust();
      const first = await add(session, p2, BASE);
      const second = await add(session, p2, BASE, 1);
      const secret = await setSecret(session, 'predation');

      await giveInitiativeTo(session, p2);
      await session.move(p2, first.id, LEFT, 0);
      await giveInitiativeTo(session, p2);
      await session.move(p2, second.id, RIGHT, 0);

      expect(secret.location).toBe(LEFT);
      expect(first.remainingHp).toBe(10);
      expect(second.remainingHp).toBe(10);
    });

    it('is worth placing for the AI where a ready ally wins against an enemy', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const secret = await session.addCardToHand<SecretCard>(p1, 'predation');
      const valueAt = (zone: typeof LEFT | typeof RIGHT) =>
        secret.blueprint.aiHints.shouldPlaceAt(session.game, secret, zone);
      expect(valueAt(LEFT)).toBe(0);

      await add(session, p2, BASE, 0, fragile.id);
      expect(valueAt(LEFT)).toBeGreaterThan(0);
      expect(valueAt(RIGHT)).toBe(0);

      await ally.exhaust();
      expect(valueAt(LEFT)).toBe(0);
    });
  });

  const stun = (session: TestSession, minion: MinionCard) =>
    minion.modifiers.add(new StunnedModifier(session.game, minion));

  const declareScore = async (session: TestSession, minion: MinionCard) => {
    const playerId = minion.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.dispatch({ type: 'score', payload: { playerId, minionId: minion.id } });
  };

  describe('The Dredger', () => {
    it('damages the ready enemies everywhere at the end of the turn, until it breaks', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const ready = await add(session, p2, LEFT);
      const inBase = await add(session, p2, BASE);
      const exhausted = await add(session, p2, RIGHT);
      await exhausted.exhaust();
      const dredger = await addArtifact(session, 'the-dredger');

      await nextTurn(session);

      expect(ready.remainingHp).toBe(8);
      expect(inBase.remainingHp).toBe(8);
      expect(exhausted.remainingHp).toBe(10);
      expect(ally.remainingHp).toBe(10);
      expect(dredger.remainingDurability).toBe(2);

      await nextTurn(session);
      await nextTurn(session);
      await nextTurn(session);
      expect(ready.remainingHp).toBe(4);
      expect(dredger.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });
  });

  describe('Coldbiter', () => {
    it('damages enemies at both battlefields at the end of the turn, Stunned ones more', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const stunned = await add(session, p2, LEFT);
      const other = await add(session, p2, RIGHT);
      const inBase = await add(session, p2, BASE);
      // stunned before the artifact exists: its stun still has to count
      await stun(session, stunned);
      await stun(session, inBase);
      const coldbiter = await addArtifact(session, 'coldbiter');

      await nextTurn(session);

      expect(stunned.remainingHp).toBe(8);
      expect(other.remainingHp).toBe(9);
      expect(inBase.remainingHp).toBe(10);
      expect(ally.remainingHp).toBe(10);
      expect(coldbiter.remainingDurability).toBe(1);

      await nextTurn(session);
      expect(stunned.remainingHp).toBe(7);
      expect(coldbiter.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });
  });

  describe('Snowpiercer', () => {
    const getInfluence = (session: TestSession, playerId: TestPlayerId) =>
      session.getPlayer(playerId).boardSide.leftBattlefield.commandmentScore;

    it('overwhelms a Stunned minion it attacks', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      await boost(session, 'snowpiercer', ally);
      expect(ally.atk).toBe(4);
      expect(ally.keywordManager.keywords).not.toContain(KEYWORDS.OVERWHELM);

      await stun(session, enemy);
      await attack(session, ally, enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(getInfluence(session, p1)).toBe(1);
      expect(ally.keywordManager.keywords).not.toContain(KEYWORDS.OVERWHELM);
    });

    it('does not overwhelm other minions, nor when retaliating', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      const attacker = await add(session, p2, LEFT, 1, fragile.id);
      await boost(session, 'snowpiercer', ally);

      await attack(session, attacker, ally);
      expect(attacker.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      await attack(session, ally, enemy);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);

      expect(getInfluence(session, p1)).toBe(0);
    });
  });

  describe('Avalanche', () => {
    it('damages and stuns every enemy there, and the one that scores still does', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const other = await add(session, p2, LEFT, 1);
      const elsewhere = await add(session, p2, RIGHT);
      const secret = await setSecret(session, 'avalanche');

      await declareScore(session, enemy);

      for (const minion of [enemy, other]) {
        expect(minion.remainingHp).toBe(8);
        expect(minion.modifiers.has(StunnedModifier)).toBe(true);
      }
      for (const minion of [ally, elsewhere]) {
        expect(minion.remainingHp).toBe(10);
        expect(minion.modifiers.has(StunnedModifier)).toBe(false);
      }
      expect(session.player2.boardSide.leftBattlefield.commandmentScore).toBe(3);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('prevents the score when it destroys the enemy', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, fragile.id);
      await enemy.takeDamage(enemy, new AbilityDamage(1));
      await setSecret(session, 'avalanche');

      await declareScore(session, enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.player2.boardSide.leftBattlefield.commandmentScore).toBe(0);
      expect(session.game.scoringSystem.state).toBe(SCORING_STEPS.DECLARE_SCORING);
    });

    it('ignores its owner scoring and the other battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const elsewhere = await add(session, p2, RIGHT);
      const secret = await setSecret(session, 'avalanche');

      await declareScore(session, ally);
      await declareScore(session, elsewhere);

      expect(secret.location).toBe(LEFT);
    });

    it('is only worth placing for the AI where there are enemies', async () => {
      const session = await start();
      await add(session, p2, LEFT);
      await add(session, p1, LEFT);
      await add(session, p1, RIGHT);
      const secret = await session.addCardToHand<SecretCard>(p1, 'avalanche');
      const valueAt = (zone: typeof LEFT | typeof RIGHT) =>
        secret.blueprint.aiHints.shouldPlaceAt(session.game, secret, zone);

      expect(valueAt(LEFT)).toBeGreaterThan(0);
      expect(valueAt(RIGHT)).toBe(0);
    });
  });

  describe('Icebreak Ambush', () => {
    // an enemy moves there, and the spaces at these indexes are chosen
    const spring = async (session: TestSession, indexes: number[]) => {
      const enemy = await add(session, p2, BASE);
      await giveInitiativeTo(session, p2);
      const moving = session.move(p2, enemy.id, LEFT, 0);
      for (const [count, index] of indexes.entries()) {
        await vi.waitFor(() => {
          expect(session.interaction.state).toBe(
            INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
          );
          const { ctx } = session.game.interaction.getContext() as any;
          expect(ctx.selectedSpaces).toHaveLength(count);
        });
        await session.dispatch({
          type: 'selectSpaceOnBoard',
          payload: { playerId: p1, id: session.getBoardSpace(p1, LEFT, index).id }
        });
      }
      await moving;
    };

    it('summons 2 ready Ghost Wolves in the chosen spaces when an enemy moves there', async () => {
      const session = await start();
      const secret = await setSecret(session, 'icebreak-ambush');

      await spring(session, [0, 2]);

      for (const index of [0, 2]) {
        const wolf = session.getBoardSpace(p1, LEFT, index).card as MinionCard;
        expect(wolf.blueprint.id).toBe('ghost-wolf');
        expect(wolf.player.id).toBe(p1);
        expect(wolf.isExhausted).toBe(false);
      }
      expect(session.player1.minions).toHaveLength(2);
      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('summons a single one when there is only room for one', async () => {
      const session = await start();
      const spaces = session.player1.boardSide.leftBattlefield.spaces;
      for (const space of spaces.slice(1)) {
        await add(session, p1, LEFT, space.position.index);
      }
      const before = session.player1.minions.length;
      await setSecret(session, 'icebreak-ambush');

      await spring(session, [spaces[0].position.index]);

      expect(session.player1.minions).toHaveLength(before + 1);
      expect((spaces[0].card as MinionCard).blueprint.id).toBe('ghost-wolf');
    });

    it('stays hidden without room there, or when the enemy moves elsewhere', async () => {
      const session = await start();
      const spaces = session.player1.boardSide.leftBattlefield.spaces;
      for (const space of spaces) await add(session, p1, LEFT, space.position.index);
      const first = await add(session, p2, BASE);
      const second = await add(session, p2, BASE, 1);
      const secret = await setSecret(session, 'icebreak-ambush');

      await giveInitiativeTo(session, p2);
      await session.move(p2, first.id, LEFT, 0);
      await giveInitiativeTo(session, p2);
      await session.move(p2, second.id, RIGHT, 0);

      expect(secret.location).toBe(LEFT);
    });
  });

  describe('Polarity', () => {
    it('swaps the attack and remaining HP before the strikes', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, weak.id);
      const enemy = await add(session, p2, LEFT);
      await enemy.takeDamage(enemy, new AbilityDamage(1));
      const secret = await setSecret(session, 'polarity');

      // 3 atk and 9 hp left against 1 atk and 2 hp
      await attack(session, enemy, ally);

      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(ally.atk).toBe(3);
      expect(ally.remainingHp).toBe(8);
      expect(ally.commandment).toBe(weak.commandment);
      // destroyed by the retaliation
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expectCombatOver(session);

      await nextTurn(session);
      expect(ally.atk).toBe(3);
      expect(ally.remainingHp).toBe(8);
    });

    it('swaps again with other amounts', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, weak.id);
      const first = await add(session, p2, LEFT);
      const second = await add(session, p2, LEFT, 1, fragile.id);
      await setSecret(session, 'polarity');
      await attack(session, first, ally);
      expect([ally.atk, ally.remainingHp]).toEqual([3, 9]);

      await setSecret(session, 'polarity');
      await attack(session, second, ally);

      // it got 3 atk and 3 hp, then took the 3 damage of an attacker with 3 atk and 9 hp
      expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect([second.atk, second.remainingHp]).toEqual([3, 6]);
    });

    it('ignores its owner attacking and the other battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const target = await add(session, p2, LEFT);
      const allyElsewhere = await add(session, p1, RIGHT);
      const enemyElsewhere = await add(session, p2, RIGHT);
      const secret = await setSecret(session, 'polarity');

      await attack(session, ally, target);
      await attack(session, enemyElsewhere, allyElsewhere);

      expect(secret.location).toBe(LEFT);
    });

    it('is only worth placing for the AI where an enemy is stronger than an ally', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, weak.id);
      await add(session, p2, LEFT);
      await add(session, p1, RIGHT);
      await add(session, p2, RIGHT, 0, weak.id);
      const secret = await session.addCardToHand<SecretCard>(p1, 'polarity');
      const valueAt = (zone: typeof LEFT | typeof RIGHT) =>
        secret.blueprint.aiHints.shouldPlaceAt(session.game, secret, zone);

      expect(valueAt(LEFT)).toBeGreaterThan(0);
      expect(valueAt(RIGHT)).toBe(0);
    });
  });

  it.each(['prism-barrier', 'astral-phasing', 'betrayal', 'punish'])(
    'the AI values %s where an ally is threatened',
    async blueprintId => {
      const session = await start();
      await add(session, p1, LEFT, 0, fragile.id);
      await add(session, p2, LEFT);
      await add(session, p2, LEFT, 1);
      const secret = await session.addCardToHand<SecretCard>(p1, blueprintId);
      const valueAt = (zone: typeof LEFT | typeof RIGHT) =>
        secret.blueprint.aiHints.shouldPlaceAt(session.game, secret, zone);

      expect(valueAt(LEFT)).toBeGreaterThan(0);
      expect(valueAt(RIGHT)).toBe(0);
    }
  );
});
