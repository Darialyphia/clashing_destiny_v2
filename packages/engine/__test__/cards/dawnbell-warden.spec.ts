import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import { PLAY_TIMING } from '../../src/ai/play-plan';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const BASE = CARD_LOCATIONS.BASE;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

// 0/1/20
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 20 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

const statsOf = (minion: MinionCard) => [minion.commandment, minion.atk, minion.maxHp];

describe('Dawnbell Warden', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ SHOULD_PAY_MANA: false, CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const waitForState = (
    session: TestSession,
    state: (typeof INTERACTION_STATES)[keyof typeof INTERACTION_STATES]
  ) =>
    vi.waitFor(() => expect(session.game.interaction.getState()).toBe(state), {
      interval: 5
    });

  // summons the Warden in the last space of the base, without waiting for its effect
  const play = async (session: TestSession) => {
    const warden = await session.addCardToHand<MinionCard>(p1, 'dawnbell-warden');
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, warden.id);
    await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, BASE, 5).id }
    });
    return { warden, playing };
  };

  const getTargets = (session: TestSession) =>
    session.game.interaction
      .getContext<'selecting_cards_on_board'>()
      .ctx.serialize().elligibleCards;

  const playOn = async (session: TestSession, target: MinionCard) => {
    const { warden, playing } = await play(session);
    await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: target.id }
    });
    await playing;
    return warden;
  };

  it('gives +1/+0/+0 to the chosen ally, and to nobody else', async () => {
    const session = await start();
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 0);
    const otherAlly = await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    const enemy = await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    const warden = await playOn(session, ally);

    expect(statsOf(ally)).toEqual([1, 1, 20]);
    expect(statsOf(otherAlly)).toEqual([0, 1, 20]);
    expect(statsOf(enemy)).toEqual([0, 1, 20]);
    expect(statsOf(warden)).toEqual([2, 2, 3]);
  });

  it('can target any other ally minion, wherever it is', async () => {
    const session = await start();
    const allies = [
      await session.addMinionToBoard(p1, filler.id, BASE, 0),
      await session.addMinionToBoard(p1, filler.id, LEFT, 0),
      await session.addMinionToBoard(p1, filler.id, RIGHT, 0)
    ];
    await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    await play(session);
    await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);

    // neither itself nor the enemy
    expect(getTargets(session).sort()).toEqual(allies.map(ally => ally.id).sort());
  });

  it('does not ask for a target when it has no other ally', async () => {
    const session = await start();
    await session.addMinionToBoard(p2, filler.id, LEFT, 0);

    const { warden, playing } = await play(session);
    await playing;

    expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    expect(warden.location).toBe(BASE);
    expect(statsOf(warden)).toEqual([2, 2, 3]);
  });

  it('makes the ally score for more this turn', async () => {
    const session = await start();
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 0);

    await playOn(session, ally);
    await giveInitiativeTo(session, p1);
    await session.dispatch({
      type: 'score',
      payload: { playerId: p1, minionId: ally.id }
    });

    expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(1);
  });

  it('wears off at the end of the turn', async () => {
    const session = await start();
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 0);
    await playOn(session, ally);
    expect(ally.commandment).toBe(1);

    const turn = session.game.turnSystem.elapsedTurns;
    while (session.game.turnSystem.elapsedTurns === turn) {
      await session.pass(session.game.turnSystem.initiativePlayer.id as TestPlayerId);
    }

    expect(ally.commandment).toBe(0);
  });

  describe('AI', () => {
    const hints = (session: TestSession, warden: MinionCard) => ({
      playBonus:
        warden.blueprint.aiHints.shouldPlay(session.game, warden) -
        defaultAIMinion.shouldPlay(session.game, warden),
      timing: warden.blueprint.aiHints.getPlayTiming(session.game, warden)
    });

    it('wants to play it while an ally can still score, and holds it back otherwise', async () => {
      const session = await start();
      const warden = await session.addCardToHand<MinionCard>(p1, 'dawnbell-warden');
      const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 0);

      expect(hints(session, warden).playBonus).toBeGreaterThan(0);
      expect(hints(session, warden).timing).toBe(PLAY_TIMING.ANY);

      await ally.exhaust();
      expect(hints(session, warden).playBonus).toBeLessThan(0);
      expect(hints(session, warden).timing).toBe(PLAY_TIMING.LATE);
    });

    it('prefers a target that can still score', async () => {
      const session = await start();
      const ready = await session.addMinionToBoard(p1, filler.id, LEFT, 0);
      const exhausted = await session.addMinionToBoard(p1, filler.id, LEFT, 1);
      await exhausted.exhaust();

      const { warden } = await play(session);
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
      const score = (target: MinionCard) =>
        ctx.aiHints.shouldPick(target, session.game, warden.player, ctx);

      expect(score(ready)).toBeGreaterThan(score(exhausted));
    });

    it('is no keener than any other minion to attack', async () => {
      const session = await start();
      const warden = await session.addMinionToBoard(p1, 'dawnbell-warden', LEFT, 0);
      await session.addMinionToBoard(p1, filler.id, LEFT, 1);
      const enemy = await session.addMinionToBoard(p2, filler.id, LEFT, 0);

      expect(warden.blueprint.aiHints.shouldAttack(session.game, warden, enemy)).toBe(
        defaultAIMinion.shouldAttack(session.game, warden, enemy)
      );
    });
  });
});
