import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { EphemeralModifier } from '../../src/modifier/modifiers/ephemeral.modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
const BASE = CARD_LOCATIONS.BASE;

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

  const getCopies = (session: TestSession, original: MinionCard) =>
    session.player1.minions.filter(
      minion => minion.blueprintId === original.blueprintId && !minion.equals(original)
    );

  it.each([
    { from: LEFT, to: RIGHT },
    { from: RIGHT, to: LEFT }
  ])(
    'summons a ready Ephemeral copy on $to when it attacks on $from',
    async ({ from, to }) => {
      const session = await start();
      const dancer = await session.addMinionToBoard(p1, 'mirage-dancer', from, 0);
      const target = await session.addMinionToBoard(p2, filler.id, from, 0);

      await attack(session, dancer, target);

      const copies = getCopies(session, dancer);
      expect(copies).toHaveLength(1);
      expect(copies[0].location).toBe(to);
      expect(copies[0].isExhausted).toBe(false);
      expect(copies[0].modifiers.has(EphemeralModifier)).toBe(true);
      expect(dancer.modifiers.has(EphemeralModifier)).toBe(false);
      expect(target.remainingHp).toBe(filler.maxHp - dancer.atk);
    }
  );

  it('banishes the copy, but not the original, at the end of the turn', async () => {
    const session = await start();
    const dancer = await session.addMinionToBoard(p1, 'mirage-dancer', LEFT, 0);
    const target = await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    await attack(session, dancer, target);
    const [copy] = getCopies(session, dancer);
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as TestPlayerId);
    await session.pass(first.opponent.id as TestPlayerId);
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );

    expect(copy.location).toBe(CARD_LOCATIONS.BANISH_PILE);
    expect(dancer.location).toBe(LEFT);
  });

  it('summons a copy that does not have the effect', async () => {
    const session = await start();
    const dancer = await session.addMinionToBoard(p1, 'mirage-dancer', LEFT, 0);
    const target = await session.addMinionToBoard(p2, filler.id, LEFT, 0);
    const otherTarget = await session.addMinionToBoard(p2, filler.id, RIGHT, 0);

    await attack(session, dancer, target);
    const [copy] = getCopies(session, dancer);
    await attack(session, copy, otherTarget);

    expect(otherTarget.remainingHp).toBe(filler.maxHp - copy.atk);
    expect(getCopies(session, dancer)).toEqual([copy]);
    expect(dancer.serialize().description).toContain('Summon a copy');
    expect(copy.serialize().description).not.toContain('Summon a copy');
  });

  it('still attacks, without a copy, when the other battlefield is full', async () => {
    const session = await start();
    const dancer = await session.addMinionToBoard(p1, 'mirage-dancer', LEFT, 0);
    for (const index of [0, 1, 2]) {
      await session.addMinionToBoard(p1, filler.id, RIGHT, index);
    }
    const target = await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    await attack(session, dancer, target);

    expect(getCopies(session, dancer)).toHaveLength(0);
    expect(target.remainingHp).toBe(filler.maxHp - dancer.atk);
  });

  it('does nothing if it is in the base when the effect resolves', async () => {
    const session = await start();
    const dancer = await session.addMinionToBoard(p1, 'mirage-dancer', LEFT, 0);
    const target = await session.addMinionToBoard(p2, filler.id, LEFT, 0);
    // emitted right before the effect resolves
    session.game.on(GAME_EVENTS.CARD_EFFECT_TRIGGERED, async event => {
      if (event.data.card.equals(dancer)) await dancer.move(BASE, 0);
    });

    await attack(session, dancer, target);

    expect(dancer.location).toBe(BASE);
    expect(getCopies(session, dancer)).toHaveLength(0);
  });
});
