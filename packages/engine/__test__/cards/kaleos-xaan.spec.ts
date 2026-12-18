import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_SCORE } from '../../src/ai/ai-score';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { RootedModifier } from '../../src/modifier/modifiers/rooted.modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const BASE = CARD_LOCATIONS.BASE;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, manaCost: 3 });
const dummy = makeTestMinion({ id: 'test-dummy', manaSupply: 1, maxHp: 20 });
const killer = {
  ...makeTestMinion({ id: 'test-killer', manaSupply: 1, maxHp: 20 }),
  atk: 10
};

// survives the killer, and has nothing to gain from being on a battlefield
const wall = {
  ...makeTestMinion({ id: 'test-wall', manaSupply: 1, maxHp: 20 }),
  atk: 0
};
// worth more than Kaleos, but dies to the killer
const precious = {
  ...makeTestMinion({ id: 'test-precious', manaSupply: 1, maxHp: 5 }),
  atk: 20,
  commandment: 5
};

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Kaleos Xaan', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, dummy, killer, wall, precious)
      .withConfig({ SHOULD_PAY_MANA: false, CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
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

  const waitForSwapPrompt = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.game.interaction.getState()).toBe(
        INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
      )
    );

  const getSwapTargets = (session: TestSession) => {
    const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
    return ctx.serialize().elligibleCards;
  };

  const selectCard = (session: TestSession, card: MinionCard) =>
    session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: card.player.id, cardId: card.id }
    });

  const setup = async (enemyId = dummy.id) => {
    const session = await start();
    const kaleos = await session.addMinionToBoard(p1, 'kaleos-xaan', LEFT, 0);
    const enemy = await session.addMinionToBoard(p2, enemyId, LEFT, 0);
    return { session, kaleos, enemy };
  };

  it('deals Backstab damage to an exhausted minion and stays exhausted', async () => {
    const { session, kaleos, enemy } = await setup();
    await enemy.exhaust();
    const backstabs: unknown[] = [];
    session.game.on(GAME_EVENTS.MINION_BACKSTAB, event => {
      backstabs.push(event.data);
    });

    await attack(session, kaleos, enemy);

    expect(enemy.remainingHp).toBe(enemy.maxHp - kaleos.atk - 2);
    expect(backstabs).toEqual([{ card: kaleos, target: enemy }]);
    expect(kaleos.isExhausted).toBe(true);
  });

  it('swaps position with the chosen ally after attacking', async () => {
    const { session, kaleos, enemy } = await setup();
    const inBase = await session.addMinionToBoard(p1, dummy.id, BASE, 2);
    const inOtherBattlefield = await session.addMinionToBoard(p1, dummy.id, RIGHT, 1);
    const moved: MinionCard[] = [];
    session.game.on(GAME_EVENTS.CARD_AFTER_MOVE, event => {
      moved.push(event.data.card as MinionCard);
    });

    const attacking = attack(session, kaleos, enemy);
    await waitForSwapPrompt(session);
    expect(enemy.remainingHp).toBe(enemy.maxHp - kaleos.atk);
    // neither itself nor the enemy
    expect(getSwapTargets(session).sort()).toEqual(
      [inBase.id, inOtherBattlefield.id].sort()
    );
    await selectCard(session, inBase);
    await attacking;

    expect(kaleos.position).toBe(session.getBoardSpace(p1, BASE, 2));
    expect(inBase.position).toBe(session.getBoardSpace(p1, LEFT, 0));
    expect(kaleos.isExhausted).toBe(true);
    expect(inBase.isExhausted).toBe(false);
    expect(moved).toEqual([kaleos, inBase]);
    // the attack still hands over the initiative
    expect(session.game.turnSystem.initiativePlayer.id).toBe(p2);
  });

  it('can swap with an ally on the same battlefield', async () => {
    const { session, kaleos, enemy } = await setup();
    const ally = await session.addMinionToBoard(p1, dummy.id, LEFT, 1);

    const attacking = attack(session, kaleos, enemy);
    await waitForSwapPrompt(session);
    await selectCard(session, ally);
    await attacking;

    expect(kaleos.position).toBe(session.getBoardSpace(p1, LEFT, 1));
    expect(ally.position).toBe(session.getBoardSpace(p1, LEFT, 0));
  });

  it('can decline the swap', async () => {
    const { session, kaleos, enemy } = await setup();
    const ally = await session.addMinionToBoard(p1, dummy.id, BASE, 0);

    const attacking = attack(session, kaleos, enemy);
    await waitForSwapPrompt(session);
    await session.cancelInteraction(p1);
    await attacking;

    expect(kaleos.location).toBe(LEFT);
    expect(ally.location).toBe(BASE);
    expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
  });

  it('does not ask when the only other ally cannot move', async () => {
    const { session, kaleos, enemy } = await setup();
    const ally = await session.addMinionToBoard(p1, dummy.id, BASE, 0);
    await ally.modifiers.add(new RootedModifier(session.game, ally));

    await attack(session, kaleos, enemy);

    expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    expect(kaleos.location).toBe(LEFT);
  });

  it('does not ask when it cannot move itself', async () => {
    const { session, kaleos, enemy } = await setup();
    await session.addMinionToBoard(p1, dummy.id, BASE, 0);
    await kaleos.modifiers.add(new RootedModifier(session.game, kaleos));

    await attack(session, kaleos, enemy);

    expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    expect(kaleos.location).toBe(LEFT);
  });

  it('does not ask when it dies attacking', async () => {
    const { session, kaleos, enemy } = await setup(killer.id);
    const ally = await session.addMinionToBoard(p1, dummy.id, BASE, 0);

    await attack(session, kaleos, enemy);

    expect(kaleos.isAlive).toBe(false);
    expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    expect(ally.location).toBe(BASE);
  });

  it('does not ask when another ally attacks', async () => {
    const { session, enemy } = await setup();
    const ally = await session.addMinionToBoard(p1, dummy.id, LEFT, 1);

    await attack(session, ally, enemy);

    expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
  });

  describe('AI', () => {
    // what the AI thinks of swapping with an ally, once Kaleos has attacked
    const getSwapScore = async (
      session: TestSession,
      kaleos: MinionCard,
      enemy: MinionCard,
      ally: MinionCard
    ) => {
      const attacking = attack(session, kaleos, enemy);
      await waitForSwapPrompt(session);
      const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
      const score = ctx.aiHints.shouldPick(ally, session.game, kaleos.player, ctx);
      await session.cancelInteraction(p1);
      await attacking;
      return score;
    };

    it('retreats from an enemy that could destroy it', async () => {
      const { session, kaleos, enemy } = await setup();
      await session.addMinionToBoard(p2, killer.id, LEFT, 1);
      const ally = await session.addMinionToBoard(p1, wall.id, BASE, 0);

      expect(await getSwapScore(session, kaleos, enemy, ally)).toBeGreaterThan(
        AI_SCORE.PASS
      );
    });

    it('does not swap for nothing', async () => {
      const { session, kaleos, enemy } = await setup();
      const ally = await session.addMinionToBoard(p1, wall.id, BASE, 0);

      expect(await getSwapScore(session, kaleos, enemy, ally)).toBeLessThanOrEqual(
        AI_SCORE.PASS
      );
    });

    it('does not sacrifice a better ally to save itself', async () => {
      const { session, kaleos, enemy } = await setup();
      await session.addMinionToBoard(p2, killer.id, LEFT, 1);
      const ally = await session.addMinionToBoard(p1, precious.id, BASE, 0);
      await ally.exhaust();

      expect(await getSwapScore(session, kaleos, enemy, ally)).toBeLessThanOrEqual(
        AI_SCORE.PASS
      );
    });
  });
});
