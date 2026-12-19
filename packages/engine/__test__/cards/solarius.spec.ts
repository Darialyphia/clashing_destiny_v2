import { afterEach, describe, expect, it } from 'vitest';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

// 0/1/4
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

const statsOf = (minion: MinionCard) => [minion.commandment, minion.atk, minion.maxHp];

describe('Solarius', () => {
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

  const score = async (session: TestSession, minion: MinionCard) => {
    const playerId = minion.player.id as TestPlayerId;
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
    await session.dispatch({ type: 'score', payload: { playerId, minionId: minion.id } });
  };

  it('gives its allies here +0/+1/+1, not itself, when it scores with Zeal', async () => {
    const session = await start();
    // 2/2/4, its 2 influence brings the battlefield to the 3 Zeal needs
    const solarius = await session.addMinionToBoard(p1, 'solarius', LEFT, 0);
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    session.player1.boardSide.leftBattlefield.setScore(1);

    await score(session, solarius);

    expect(statsOf(ally)).toEqual([0, 2, 5]);
    expect(statsOf(solarius)).toEqual([2, 2, 4]);
  });

  it('gives nothing when the battlefield stays under 3 influence', async () => {
    const session = await start();
    const solarius = await session.addMinionToBoard(p1, 'solarius', LEFT, 0);
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 1);

    await score(session, solarius);

    expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(2);
    expect(statsOf(solarius)).toEqual([2, 2, 4]);
    expect(statsOf(ally)).toEqual([0, 1, 4]);
  });

  it('leaves enemies here and allies at the other battlefield alone', async () => {
    const session = await start();
    const solarius = await session.addMinionToBoard(p1, 'solarius', LEFT, 0);
    const allyElsewhere = await session.addMinionToBoard(p1, filler.id, RIGHT, 0);
    const enemy = await session.addMinionToBoard(p2, filler.id, LEFT, 0);
    session.player1.boardSide.leftBattlefield.setScore(1);

    await score(session, solarius);

    expect(statsOf(allyElsewhere)).toEqual([0, 1, 4]);
    expect(statsOf(enemy)).toEqual([0, 1, 4]);
  });

  it('stacks its buff each time it scores', async () => {
    const session = await start();
    const solarius = await session.addMinionToBoard(p1, 'solarius', LEFT, 0);
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    session.player1.boardSide.leftBattlefield.setScore(1);

    await score(session, solarius);
    await solarius.wakeUp();
    await score(session, solarius);

    expect(statsOf(ally)).toEqual([0, 3, 6]);
  });

  it('makes the AI keener to score once its score would reach Zeal', async () => {
    const session = await start();
    const solarius = await session.addMinionToBoard(p1, 'solarius', LEFT, 0);
    await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    const shouldScore = () =>
      solarius.blueprint.aiHints.shouldScore(session.game, solarius);

    expect(shouldScore()).toBe(defaultAIMinion.shouldScore(session.game, solarius));

    session.player1.boardSide.leftBattlefield.setScore(1);
    expect(shouldScore()).toBeGreaterThan(
      defaultAIMinion.shouldScore(session.game, solarius)
    );
  });
});
