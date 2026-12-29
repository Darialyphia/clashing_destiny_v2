import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@game/shared';
import { AISystem } from '../../src/ai/ai.system';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;

const minion = makeTestMinion({ id: 'test-minion', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AISystem', () => {
  const sessions: TestSession[] = [];
  const ais: AISystem[] = [];

  afterEach(() => {
    for (const ai of ais.splice(0)) ai.shutdown();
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

  const makeAI = (
    session: TestSession,
    options: ConstructorParameters<typeof AISystem>[2]
  ) => {
    const ai = new AISystem(session.game, p1, options);
    ais.push(ai);
    return ai;
  };

  // the AI reacts to a snapshot: called directly so the test controls when
  const reactToSnapshot = (ai: AISystem) => ai.act();

  it('waits at least the minimum move duration before playing its move', async () => {
    const session = await start();
    const ai = makeAI(session, { minMoveDuration: 300, moveTimeout: 5_000 });
    const dispatch = vi.spyOn(session.game, 'dispatch');

    const reaction = reactToSnapshot(ai);
    await waitFor(150);
    expect(dispatch).not.toHaveBeenCalled();

    await reaction;
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][0].payload).toMatchObject({ playerId: p1 });
  });

  it('drops its move if a newer snapshot arrived while waiting', async () => {
    const session = await start();
    const ai = makeAI(session, { minMoveDuration: 200, moveTimeout: 5_000 });
    const dispatch = vi.spyOn(session.game, 'dispatch');

    const stale = reactToSnapshot(ai);
    const latest = reactToSnapshot(ai);
    await Promise.all([stale, latest]);

    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  // the game can take snapshots one right after the other: playing a move for each would act twice
  it('drops its move for a snapshot followed at once by another, even without a minimum duration', async () => {
    const session = await start();
    const ai = makeAI(session, { minMoveDuration: 0, moveTimeout: 5_000 });
    const dispatch = vi.spyOn(session.game, 'dispatch');

    const stale = reactToSnapshot(ai);
    const latest = reactToSnapshot(ai);
    await Promise.all([stale, latest]);

    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('surrenders when it plays no move before the timeout', async () => {
    const session = await start();
    const ai = makeAI(session, { minMoveDuration: 0, moveTimeout: 100 });
    vi.spyOn(ai, 'getBestMove').mockImplementation(() => {
      throw new Error('broken hint');
    });

    await reactToSnapshot(ai);
    expect(session.game.gamePhaseSystem.getState()).not.toBe(GAME_PHASES.GAME_END);

    await waitFor(300);
    expect(session.game.gamePhaseSystem.getState()).toBe(GAME_PHASES.GAME_END);
  });

  it('stops acting once it has chosen its cards while its opponent still chooses', async () => {
    const session = await TestSession.builder()
      .withBlueprints(minion)
      .withConfig({
        SHOULD_PAY_MANA: false,
        INITIAL_HAND_SIZE: 3,
        START_OF_GAME_MULLIGANED_CARDS: 3
      })
      .withPlayer1Deck(deckOf(minion.id, 10))
      .withPlayer2Deck(deckOf(minion.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(
      snapshot =>
        snapshot.kind === 'state' &&
        snapshot.state.interaction.state === INTERACTION_STATES.CHOOSING_CARDS
    );
    const ai = makeAI(session, { minMoveDuration: 0, moveTimeout: 5_000 });

    await ai.playBestMove();

    // choosing again would be rejected, and a rejected input ends the game in the client
    expect(session.game.activePlayers.map(player => player.id)).toEqual([
      TEST_PLAYER_IDS.player2
    ]);
    expect(ai.getBestMove()).toBeUndefined();
  });

  describe('with mistakes', () => {
    const move = (type: string, score: number) =>
      ({ input: { type, payload: { playerId: p1 } }, score }) as any;

    it('plays its second or third best move, never a useless one nor a pass', async () => {
      const ai = makeAI(await start(), { mistakeChance: 1 });
      const [best, second, third, fourth] = [40, 30, 20, 10].map(score =>
        move('score', score)
      );
      const picked = new Set(
        Array.from({ length: 50 }, () => ai.pickMove([best, second, third, fourth]))
      );
      expect(picked).toEqual(new Set([second, third]));
      expect(ai.pickMove([best, move('pass', 5), move('score', -10)])).toBe(best);
    });

    it('waits for beforeMove', async () => {
      const session = await start();
      let resolve = () => {};
      const ai = makeAI(session, {
        minMoveDuration: 0,
        beforeMove: () => new Promise<void>(r => (resolve = r))
      });
      const dispatch = vi.spyOn(session.game, 'dispatch').mockResolvedValue(undefined);
      const reaction = reactToSnapshot(ai);
      await waitFor(30);
      expect(dispatch).not.toHaveBeenCalled();
      resolve();
      await reaction;
      expect(dispatch).toHaveBeenCalledTimes(1);
    });
  });
});
