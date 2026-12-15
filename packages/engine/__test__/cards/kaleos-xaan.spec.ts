import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, manaCost: 3 });
const dummy = makeTestMinion({ id: 'test-dummy', manaSupply: 1, maxHp: 20 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Kaleos Xaan', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, dummy)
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
      payload: { playerId: attacker.player.id, attackerId: attacker.id, targetId: target.id }
    });

  const setup = async () => {
    const session = await start();
    const kaleos = await session.addMinionToBoard(p1, 'kaleos-xaan', LEFT, 0);
    const first = await session.addMinionToBoard(p2, dummy.id, LEFT, 0);
    const second = await session.addMinionToBoard(p2, dummy.id, LEFT, 1);
    return { session, kaleos, first, second };
  };

  it('deals Backstab damage to an exhausted minion and readies itself', async () => {
    const { session, kaleos, first } = await setup();
    await first.exhaust();
    const backstabs: unknown[] = [];
    session.game.on(GAME_EVENTS.MINION_BACKSTAB, event => {
      backstabs.push(event.data);
    });

    await attack(session, kaleos, first);

    expect(first.remainingHp).toBe(first.maxHp - kaleos.atk - 3);
    expect(backstabs).toEqual([{ card: kaleos, target: first }]);
    expect(kaleos.isExhausted).toBe(false);
  });

  it('stays exhausted after attacking a ready minion', async () => {
    const { session, kaleos, first } = await setup();

    await attack(session, kaleos, first);

    expect(first.remainingHp).toBe(first.maxHp - kaleos.atk);
    expect(kaleos.isExhausted).toBe(true);
  });

  it('only readies once per turn', async () => {
    const { session, kaleos, first, second } = await setup();
    await first.exhaust();
    await second.exhaust();

    await attack(session, kaleos, first);
    expect(kaleos.isExhausted).toBe(false);
    await session.pass(p2);
    await attack(session, kaleos, second);

    expect(second.remainingHp).toBe(second.maxHp - kaleos.atk - 3);
    expect(kaleos.isExhausted).toBe(true);
  });
});
