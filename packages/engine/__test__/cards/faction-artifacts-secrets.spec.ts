import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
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
import { RootedModifier } from '../../src/modifier/modifiers/rooted.modifier';
import { ShieldModifier } from '../../src/modifier/modifiers/shield.modifier';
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

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Faction artifacts and secrets', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(fighter, fragile)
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

  const equip = async (session: TestSession, blueprintId: string, target: MinionCard) => {
    const artifact = await addArtifact(session, blueprintId);
    await giveInitiativeTo(session, p1);
    const using = session.useAbility(p1, artifact.id, `${blueprintId}-equip`);
    await vi.waitFor(() =>
      expect(session.interaction.state).toBe(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD)
    );
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: target.id }
    });
    await using;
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

  describe("Dawn's Eye", () => {
    it('gives +2 attack and lets the equipped minion retaliate while exhausted', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      const eye = await equip(session, 'dawns-eye', ally);
      expect(ally.atk).toBe(5);
      await ally.exhaust();

      await attack(session, enemy, ally);

      expect(enemy.remainingHp).toBe(5);
      expect(eye.remainingDurability).toBe(1);
    });

    it('is back to full durability at the end of the turn', async () => {
      const session = await start();
      const eye = await addArtifact(session, 'dawns-eye');
      await eye.loseDurability(1);

      await nextTurn(session);

      expect(eye.remainingDurability).toBe(2);
    });

    it('is destroyed when it loses all of its durability in a turn', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const eye = await equip(session, 'dawns-eye', ally);

      await ally.takeDamage(ally, new AbilityDamage(1));
      await ally.takeDamage(ally, new AbilityDamage(1));
      expect(eye.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(ally.atk).toBe(3);

      await nextTurn(session);
      expect(eye.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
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

    it('reserves a card for the first spell of each turn', async () => {
      const session = await start();
      await add(session, p1, LEFT);
      const hiogi = await addArtifact(session, 'ornate-hiogi');

      await castSpell(session, p1);
      expect(session.getCardsInReserve(p1)).toHaveLength(1);
      expect(hiogi.remainingDurability).toBe(2);

      await castSpell(session, p1);
      expect(session.getCardsInReserve(p1)).toHaveLength(1);
      expect(hiogi.remainingDurability).toBe(2);

      await nextTurn(session);
      await castSpell(session, p1);
      expect(session.getCardsInReserve(p1)).toHaveLength(1);
      expect(hiogi.remainingDurability).toBe(1);
    });

    it('ignores the spells of the opponent', async () => {
      const session = await start();
      await add(session, p2, LEFT);
      const hiogi = await addArtifact(session, 'ornate-hiogi');

      await castSpell(session, p2);

      expect(session.getCardsInReserve(p1)).toHaveLength(0);
      expect(hiogi.remainingDurability).toBe(3);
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
      await equip(session, 'hexblade', ally);

      await attack(session, ally, enemy);

      expect([enemy.commandment, enemy.atk, enemy.maxHp]).toEqual([1, 1, 10]);
      expect(enemy.remainingHp).toBe(6);
      expect(ally.remainingHp).toBe(9);
    });

    it('keeps the debuff on later turns, and stacks it without going below 0', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await equip(session, 'hexblade', ally);
      await attack(session, ally, enemy);

      await nextTurn(session);
      expect(enemy.atk).toBe(1);
      await attack(session, ally, enemy);

      expect([enemy.commandment, enemy.atk]).toEqual([0, 0]);
    });

    it('does nothing when the equipped minion defends', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT);
      const enemy = await add(session, p2, LEFT);
      await equip(session, 'hexblade', ally);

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
      await equip(session, 'horn-of-the-forsaken', ally);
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
      await equip(session, 'horn-of-the-forsaken', ally);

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
      await equip(session, 'spectral-blade', ally);
      const { leftBattlefield } = session.player2.boardSide;
      await leftBattlefield.gainScore(2);
      const getInfluence = () => [
        session.player1.boardSide.leftBattlefield.commandmentScore,
        leftBattlefield.commandmentScore
      ];
      return { session, ally, enemy, getInfluence };
    };

    it('steals influence when the equipped minion kills by attacking', async () => {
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

    it('steals influence when the equipped minion kills by an effect', async () => {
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
      const wraithling = await add(session, p1, BASE, 0, 'wraithling');
      const cost3 = await addToDiscardPile(session, 'blood-siren');
      const cost4 = await addToDiscardPile(session, 'skull-prophet');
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
        payload: { playerId: p1, cardId: wraithling.id }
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

      expect(wraithling.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(cost3.location).toBe(CARD_LOCATIONS.RESERVE);
      expect(cost4.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(grimoire.remainingDurability).toBe(2);
      expect(grimoire.isExhausted).toBe(true);
    });

    it('needs an ally to destroy and a cheap enough minion to reserve', async () => {
      const session = await start();
      const grimoire = await addArtifact(session, 'soul-grimoire');
      await giveInitiativeTo(session, p1);
      await add(session, p1, BASE, 0, 'wraithling');
      expect(grimoire.canUseAbility(abilityId)).toBe(false);

      await addToDiscardPile(session, 'skull-prophet');
      expect(grimoire.canUseAbility(abilityId)).toBe(false);

      await addToDiscardPile(session, 'blood-siren');
      expect(grimoire.canUseAbility(abilityId)).toBe(true);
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
