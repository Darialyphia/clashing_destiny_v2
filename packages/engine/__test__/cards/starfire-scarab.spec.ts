import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateCardsGained } from '../../src/ai/evaluation';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { FlankingModifier } from '../../src/modifier/modifiers/flanking.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const BASE = CARD_LOCATIONS.BASE;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, manaCost: 3 });
const sturdy = makeTestMinion({ id: 'test-sturdy', manaSupply: 1, maxHp: 20 });
const fragile = makeTestMinion({ id: 'test-fragile', manaSupply: 1, maxHp: 1 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Starfire Scarab', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, sturdy, fragile)
      .withConfig({ SHOULD_PAY_MANA: false, CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const attack = (session: TestSession, attacker: MinionCard, target: MinionCard) =>
    session.dispatch({
      type: 'declareAttack',
      payload: {
        playerId: attacker.player.id,
        attackerId: attacker.id,
        targetId: target.id
      }
    });

  // auras update on game events, which adding a minion to the board directly does not emit
  const refreshAuras = (card: MinionCard) => card.takeDamage(card, new AbilityDamage(0));

  const getZones = (minion: MinionCard) => [
    ...new Set(minion.potentialMoveTargets.map(space => space.position.zone))
  ];

  /** an enemy Scarab on the left battlefield, facing a minion of the player with the initiative */
  const setup = async () => {
    const session = await start();
    const scarab = await session.addMinionToBoard(p2, 'starfire-scarab', LEFT, 0);
    const enemy = await session.addMinionToBoard(p1, sturdy.id, LEFT, 0);
    await refreshAuras(scarab);
    return { session, scarab, enemy };
  };

  it('can be played at a battlefield', async () => {
    const session = await start();
    const scarab = await session.addCardToHand<MinionCard>(p1, 'starfire-scarab');

    const playing = session.declarePlay(p1, scarab.id);
    await vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, LEFT, 0).id }
    });
    await playing;

    expect(scarab.location).toBe(LEFT);
  });

  it('can attack and score', async () => {
    const session = await start();
    const scarab = await session.addMinionToBoard(p1, 'starfire-scarab', LEFT, 0);
    const enemy = await session.addMinionToBoard(p2, sturdy.id, LEFT, 0);

    expect(scarab.canAttack(enemy)).toBe(true);
    expect(scarab.canScore).toBe(true);
  });

  it('does not damage enemies moving to its battlefield', async () => {
    const { session } = await setup();
    const other = await session.addMinionToBoard(p1, sturdy.id, BASE, 0);

    await session.move(p1, other.id, LEFT, 1);

    expect(other.location).toBe(LEFT);
    expect(other.remainingHp).toBe(other.maxHp);
  });

  describe('Enemies here cannot move to base', () => {
    it('leaves them no way back to base', async () => {
      const { session, enemy } = await setup();

      expect(getZones(enemy)).toEqual([]);
      // nothing left to do with its move, so the turn can be passed automatically
      expect(enemy.canMoveManually).toBe(false);

      await session.move(p1, enemy.id, BASE, 0).catch(() => {});
      expect(enemy.location).toBe(LEFT);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('also stops effects from moving them to base', async () => {
      const { session, enemy } = await setup();

      await enemy.moveToSpace(session.getBoardSpace(p1, BASE, 0));

      expect(enemy.location).toBe(LEFT);
    });

    it('still lets them move to the other battlefield', async () => {
      const { session, enemy } = await setup();
      await enemy.modifiers.add(new FlankingModifier(session.game, enemy));

      expect(getZones(enemy)).toEqual([RIGHT]);

      await session.move(p1, enemy.id, RIGHT, 0);
      expect(enemy.location).toBe(RIGHT);
      // it is free once it is away from the Scarab
      expect(getZones(enemy)).toContain(BASE);
    });

    it('refuses to bring them to base even if they can move elsewhere', async () => {
      const { session, enemy } = await setup();
      await enemy.modifiers.add(new FlankingModifier(session.game, enemy));

      await session.move(p1, enemy.id, BASE, 0).catch(() => {});

      expect(enemy.location).toBe(LEFT);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('stops them from swapping with an ally in base', async () => {
      const { session, enemy } = await setup();
      const inBase = await session.addMinionToBoard(p1, sturdy.id, BASE, 0);

      await session.player1.boardSide.swapMinionPositions(enemy, inBase);

      expect(enemy.location).toBe(LEFT);
      expect(inBase.location).toBe(BASE);
    });

    it('does not let Kaleos Xaan offer a swap it cannot make', async () => {
      const { session, scarab } = await setup();
      const kaleos = await session.addMinionToBoard(p1, 'kaleos-xaan', LEFT, 1);
      await session.addMinionToBoard(p1, sturdy.id, BASE, 0);
      const elsewhere = await session.addMinionToBoard(p1, sturdy.id, RIGHT, 0);
      await refreshAuras(scarab);

      const attacking = attack(session, kaleos, scarab);
      await vi.waitFor(() =>
        expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
      );
      const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
      const targets = ctx.serialize().elligibleCards;
      await session.cancelInteraction(p1);
      await attacking;

      // not the ally in base, where Kaleos cannot go
      expect(targets).toEqual([elsewhere.id]);
    });

    it('does not affect its allies, nor enemies elsewhere', async () => {
      const { session, scarab } = await setup();
      const ally = await session.addMinionToBoard(p2, sturdy.id, LEFT, 1);
      const elsewhere = await session.addMinionToBoard(p1, sturdy.id, RIGHT, 0);
      await refreshAuras(scarab);

      expect(getZones(scarab)).toContain(BASE);
      expect(getZones(ally)).toContain(BASE);
      expect(getZones(elsewhere)).toContain(BASE);
    });

    it('stops once the Scarab leaves the battlefield', async () => {
      const { session, scarab, enemy } = await setup();

      await scarab.moveToSpace(session.getBoardSpace(p2, BASE, 0));
      expect(getZones(enemy)).toContain(BASE);

      await scarab.moveToSpace(session.getBoardSpace(p2, LEFT, 0));
      expect(getZones(enemy)).not.toContain(BASE);

      await scarab.destroy(enemy);
      expect(getZones(enemy)).toContain(BASE);
    });
  });

  describe('On Kill', () => {
    it('draws a card when it destroys a minion by attacking', async () => {
      const session = await start();
      const scarab = await session.addMinionToBoard(p1, 'starfire-scarab', LEFT, 0);
      const enemy = await session.addMinionToBoard(p2, fragile.id, LEFT, 0);
      const cardsInHand = session.getCardsInHand(p1).length;

      await attack(session, scarab, enemy);

      expect(enemy.isAlive).toBe(false);
      expect(session.getCardsInHand(p1)).toHaveLength(cardsInHand + 1);
    });

    it('draws nothing when the minion survives', async () => {
      const session = await start();
      const scarab = await session.addMinionToBoard(p1, 'starfire-scarab', LEFT, 0);
      const enemy = await session.addMinionToBoard(p2, sturdy.id, LEFT, 0);
      const cardsInHand = session.getCardsInHand(p1).length;

      await attack(session, scarab, enemy);

      expect(session.getCardsInHand(p1)).toHaveLength(cardsInHand);
    });

    it('is worth a card to the AI', async () => {
      const session = await start();
      const scarab = await session.addMinionToBoard(p1, 'starfire-scarab', LEFT, 0);
      const weak = await session.addMinionToBoard(p2, fragile.id, LEFT, 0);
      const strong = await session.addMinionToBoard(p2, sturdy.id, LEFT, 1);
      const score = (target: MinionCard) =>
        scarab.blueprint.aiHints.shouldAttack(session.game, scarab, target);

      const base = (target: MinionCard) =>
        defaultAIMinion.shouldAttack(session.game, scarab, target);

      expect(score(weak)).toBe(
        base(weak) + evaluateCardsGained(session.player1, session.player1)
      );
      expect(score(strong)).toBe(base(strong));
    });
  });
});
