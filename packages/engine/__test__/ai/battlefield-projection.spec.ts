import { afterEach, describe, expect, it } from 'vitest';
import { AISystem } from '../../src/ai/ai.system';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AI: battlefield projection', () => {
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

  // leaves player 2 no card to play: the choice is between moving and passing
  const emptyHand = (session: TestSession) => {
    for (const card of [...session.player2.cardManager.hand]) {
      session.player2.cardManager.discard(card);
    }
  };

  it('moves to a lost battlefield to score a draw there rather than end the turn', async () => {
    const session = await start();

    // player 1 leads 4 to 2 on the left with minions that cannot score anymore
    for (const [blueprintId, index] of [
      ['ironcliffe-guardian', 0],
      ['silverguard-knight', 1]
    ] as const) {
      const minion = (await session.addMinionToBoard(
        p1,
        blueprintId,
        LEFT,
        index
      )) as MinionCard;
      await minion.exhaust();
    }
    session.player1.boardSide.leftBattlefield.setScore(4);
    session.player2.boardSide.leftBattlefield.setScore(2);
    // player 2 has the right won: ending the turn now splits the victory points
    session.player2.boardSide.rightBattlefield.setScore(3);
    emptyHand(session);
    // 2 commandment: scoring on the left makes it a draw
    const songweaver = (await session.addMinionToBoard(
      p2,
      'songweaver',
      'base',
      0
    )) as MinionCard;

    if (!session.player1.hasInitiative) await session.pass(p2);
    await session.pass(p1);
    expect(session.game.turnSystem.willPassEndTurn).toBe(true);

    const bestMove = new AISystem(session.game, p2).getBestMove();
    expect(bestMove?.input).toMatchObject({
      type: 'move',
      payload: { cardId: songweaver.id, zone: LEFT }
    });
  });

  it('does not count a minion in base as scoring on both battlefields', async () => {
    const session = await start();
    // 6 commandment in player 1's base: enough to outscore player 2 on one battlefield, not on both
    await session.addMinionToBoard(p1, 'windblade-adept', 'base', 0);
    await session.addMinionToBoard(p1, 'primus-fist', 'base', 1);
    await session.addMinionToBoard(p1, 'solarius', 'base', 2);
    const ais = [
      await session.addMinionToBoard(p2, 'dancing-blades', 'base', 0),
      await session.addMinionToBoard(p2, 'gorehorn', 'base', 1)
    ];
    emptyHand(session);
    if (!session.player2.hasInitiative) await session.pass(p1);

    const bestMove = new AISystem(session.game, p2).getBestMove();
    expect(bestMove?.input.type).toBe('move');
    expect(ais.map(minion => minion.id)).toContain(
      (bestMove?.input.payload as { cardId: string }).cardId
    );
  });
});
