import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 10 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Four Winds Magi', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async (zone: typeof LEFT | 'base' = LEFT) => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ CARDS_MULLIGANED_PER_TURN: 0, SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    await session.addMinionToBoard(p1, 'four-winds-magi', zone, 0);
    await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    const left = session.player1.boardSide.leftBattlefield;
    await left.gainScore(2);
    await left.opponentBattlefield.gainScore(2);
    return {
      session,
      scores: () => [left.commandmentScore, left.opponentBattlefield.commandmentScore]
    };
  };

  // stops at the question when there is one: answer it, then await the returned promise
  const castSpell = async (session: TestSession, playerId: TestPlayerId) => {
    const target = session
      .getPlayer(playerId)
      .minions.find(minion => minion.blueprintId === filler.id)!;
    const spell = await session.addCardToHand<SpellCard>(playerId, 'aegisBarrier');
    const { initiativePlayer } = session.game.turnSystem;
    if (initiativePlayer.id !== playerId) {
      await session.pass(initiativePlayer.id as TestPlayerId);
    }
    const playing = session.declarePlay(playerId, spell.id);
    await vi.waitFor(() =>
      expect(session.interaction.state).toBe(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD)
    );
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId, cardId: target.id }
    });
    return { playing, spell };
  };

  const castAndAnswer = async (session: TestSession, answer: 'yes' | 'no') => {
    const { playing } = await castSpell(session, p1);
    await vi.waitFor(() =>
      expect(session.interaction.state).toBe(INTERACTION_STATES.ASK_QUESTION)
    );
    const mana = session.player1.mana;
    await session.answerQuestion(p1, answer);
    await playing;
    return mana - session.player1.mana;
  };

  it('steals 1 influence here for 1 mana when its owner plays a spell and pays', async () => {
    const { session, scores } = await start();

    expect(await castAndAnswer(session, 'yes')).toBe(1);
    expect(scores()).toEqual([3, 1]);
  });

  it('steals nothing and costs nothing when its owner declines', async () => {
    const { session, scores } = await start();

    expect(await castAndAnswer(session, 'no')).toBe(0);
    expect(scores()).toEqual([2, 2]);
  });

  it.each([
    { why: 'its owner cannot pay', caster: p1, zone: LEFT, mana: 0 },
    { why: 'the opponent plays the spell', caster: p2, zone: LEFT, mana: 5 },
    { why: 'it is in the base', caster: p1, zone: 'base' as const, mana: 5 }
  ])('does not ask when $why', async ({ caster, zone, mana }) => {
    const { session, scores } = await start(zone);
    const { player1 } = session;
    await player1.spendMana(player1.mana);
    await player1.gainMana(mana);

    const { playing, spell } = await castSpell(session, caster);
    await playing;

    expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    expect(player1.mana).toBe(mana);
    expect(scores()).toEqual([2, 2]);
  });
});
