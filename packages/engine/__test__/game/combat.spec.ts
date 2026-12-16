import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

// 1 attack, 1 hp: any strike that lands is lethal
const fragile = makeTestMinion({ id: 'test-fragile', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Combat', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(fragile)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(fragile.id, 10))
      .withPlayer2Deck(deckOf(fragile.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const addMinion = (session: TestSession, playerId: TestPlayerId) =>
    session.addMinionToBoard(playerId, fragile.id, LEFT, 0) as Promise<MinionCard>;

  const attack = async (session: TestSession, attacker: MinionCard, target: MinionCard) => {
    const playerId = attacker.player.id as TestPlayerId;
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
    await session.dispatch({
      type: 'declareAttack',
      payload: { playerId, attackerId: attacker.id, targetId: target.id }
    });
  };

  const dealDamageFirst = (minion: MinionCard) =>
    minion.addInterceptor('shouldDealDamageFirst', () => true);

  it('both minions deal damage when neither strikes first', async () => {
    const session = await start();
    const attacker = await addMinion(session, p1);
    const defender = await addMinion(session, p2);

    await attack(session, attacker, defender);

    expect(attacker.isAlive).toBe(false);
    expect(defender.isAlive).toBe(false);
  });

  it('an attacker that strikes first and kills takes no retaliation', async () => {
    const session = await start();
    const attacker = await addMinion(session, p1);
    const defender = await addMinion(session, p2);
    await dealDamageFirst(attacker);

    await attack(session, attacker, defender);

    expect(defender.isAlive).toBe(false);
    expect(attacker.isAlive).toBe(true);
  });

  it('an attacker killed by a defender that strikes first deals no damage', async () => {
    const session = await start();
    const attacker = await addMinion(session, p1);
    const defender = await addMinion(session, p2);
    await dealDamageFirst(defender);

    await attack(session, attacker, defender);

    expect(attacker.isAlive).toBe(false);
    expect(defender.isAlive).toBe(true);
  });
});
