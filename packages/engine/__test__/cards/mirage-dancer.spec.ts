import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 20 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Mirage Dancer', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const attack = async (
    session: TestSession,
    attacker: MinionCard,
    target: MinionCard
  ) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== p1) await session.pass(current.id as TestPlayerId);
    await session.dispatch({
      type: 'declareAttack',
      payload: { playerId: p1, attackerId: attacker.id, targetId: target.id }
    });
  };

  const getDervishes = (session: TestSession) =>
    session.player1.minions.filter(minion => minion.blueprintId === 'wind-dervish');

  it('summons a ready Wind Dervish on its battlefield when it attacks', async () => {
    const session = await start();
    const dancer = await session.addMinionToBoard(p1, 'mirage-dancer', LEFT, 0);
    const target = await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    await attack(session, dancer, target);

    const dervishes = getDervishes(session);
    expect(dervishes).toHaveLength(1);
    expect(dervishes[0].location).toBe(LEFT);
    expect(dervishes[0].isExhausted).toBe(false);
    expect(target.remainingHp).toBe(filler.maxHp - dancer.atk);
  });

  it('still attacks, without a Dervish, when its battlefield is full', async () => {
    const session = await start();
    const dancer = await session.addMinionToBoard(p1, 'mirage-dancer', LEFT, 0);
    await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    await session.addMinionToBoard(p1, filler.id, LEFT, 2);
    const target = await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    await attack(session, dancer, target);

    expect(getDervishes(session)).toHaveLength(0);
    expect(target.remainingHp).toBe(filler.maxHp - dancer.atk);
  });
});
