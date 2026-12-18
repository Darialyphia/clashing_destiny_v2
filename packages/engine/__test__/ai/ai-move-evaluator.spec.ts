import { afterEach, describe, expect, it } from 'vitest';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;

const minion = makeTestMinion({ id: 'test-minion', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AIMoveEvaluator', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(minion)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(minion.id, 10))
      .withPlayer2Deck(deckOf(minion.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('lists the moves of the active player, best first, described', async () => {
    const session = await start();
    const moves = new AIMoveEvaluator(session.game, p1).getDescribedPossibleMoves();

    expect(moves.length).toBeGreaterThan(1);
    expect(moves.map(move => move.score)).toEqual(
      moves.map(move => move.score).toSorted((a, b) => b - a)
    );
    const play = moves.find(move => move.input.type === 'declarePlayCard')!;
    expect(play.description).toContain(`${minion.name} (`);
  });

  it('lists no move for a player who is not expected to act', async () => {
    const session = await start();

    expect(new AIMoveEvaluator(session.game, p2).getPossibleMoves()).toEqual([]);
  });
});
