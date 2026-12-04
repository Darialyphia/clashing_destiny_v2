// Runs tutorial missions in the engine only, without a browser: seconds instead of minutes.
// It has to live in packages/engine/__test__/ to run (vitest only includes that folder), see SKILL.md.
import { describe, expect, it } from 'vitest';
import {
  TutorialV2,
  type TutorialReplayCheckResult
} from '../src/tutorial/v2/tutorial';
import { missions } from '../../client/src/pages/missions/index';
import { GAME_PHASES, INTERACTION_STATES } from '../src/game/game.enums';
import { CARD_LOCATIONS } from '../src/card/card.enums';
import type { SerializedInput } from '../src/input/input-system';

const waitUntil = async (
  label: string,
  predicate: () => boolean,
  timeout = 8000
) => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeout)
      throw new Error(`Timed out waiting for: ${label}`);
    await new Promise(r => setTimeout(r, 10));
  }
};

const startMission = async (missionId: string) => {
  const mission = missions.find(m => m.id === missionId)!;
  // just enough of the client for the mission scripts: update notifications and DOM selectors that find nothing
  const listeners = new Set<(s: unknown) => void>();
  const selector = Object.assign(() => ({ element: null }), { element: null });
  const fakeClient = {
    ui: {
      displayedElements: {} as Record<string, boolean>,
      highlightedElement: null,
      highlightedCard: null,
      DOMSelectors: new Proxy({}, { get: () => selector })
    },
    state: { entities: {}, players: [] },
    onUpdateCompleted(cb: (s: unknown) => void) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }
  };
  // the dev check the client runs: does a retry rebuild the same game at the start of each step?
  const replayChecks: TutorialReplayCheckResult[] = [];
  const tutorial = new TutorialV2({
    gameOptions: { ...mission.options.gameOptions, id: 'tutorial' } as any,
    steps: mission.options.steps as any,
    meta: {},
    replayCheck: { onResult: result => replayChecks.push(result) }
  });
  // mimic the client: notify update listeners after each snapshot, and enter the first text box of each step
  // (on a retry, every box up to the first one that asks for an action, like useTutorial).
  // The other text boxes' onEnter only run when the player clicks Next: call enterBox(index) if a step needs them.
  tutorial.onSnapshot(snapshot => {
    setTimeout(() => {
      for (const cb of [...listeners]) cb(snapshot);
    }, 5);
  });
  tutorial.onEnterStep(async ctx => {
    const boxes = ctx.currentStep.textBoxes as any[];
    const lastIndex =
      ctx.retryCount > 0
        ? Math.max(
            boxes.findIndex(box => !box.canManuallyAdvance),
            0
          )
        : 0;
    for (const box of boxes.slice(0, lastIndex + 1)) {
      await box.onEnter?.(ctx);
    }
  });
  const errors: unknown[] = [];
  await tutorial.initialize(fakeClient as any);
  tutorial.ctx.game.on('game.error' as any, (e: any) =>
    errors.push(e.data.error)
  );
  await tutorial.start();

  const game = () => tutorial.ctx.game;
  const p1 = () => game().playerSystem.player1;
  const step = () => tutorial.currentStep.id;
  return {
    tutorial,
    errors,
    replayChecks,
    enterBox: async (index: number) => {
      await (tutorial.currentStep.textBoxes[index] as any).onEnter?.(
        tutorial.ctx
      );
    },
    game,
    p1,
    p2: () => game().playerSystem.player2,
    meta: () => tutorial.ctx.meta,
    step,
    // goes through the step's validation, like a player input
    dispatch: (input: SerializedInput) => tutorial.dispatch(input),
    // same, then waits until the game has handled it and player 1 can act again
    act: async (input: SerializedInput) => {
      const historyLength = game().inputSystem.serialize().length;
      const result = tutorial.dispatch(input);
      if (!result.isValid) throw new Error(`Input rejected: ${result.reason}`);
      await waitUntil(
        `${input.type} handled`,
        () => game().inputSystem.serialize().length > historyLength
      );
      await new Promise(r => setTimeout(r, 50));
    },
    waitForStep: (id: number) => waitUntil(`step ${id}`, () => step() === id),
    waitForState: (state: string) =>
      waitUntil(
        `interaction ${state}`,
        () => game().interaction.getState() === state
      ),
    waitForP1Turn: () =>
      waitUntil(
        'player 1 initiative',
        () =>
          game().turnSystem.initiativePlayer.equals(p1()) &&
          game().interaction.getState() === INTERACTION_STATES.IDLE &&
          game().gamePhaseSystem.getState() === GAME_PHASES.MAIN
      ),
    // player 1's turn, or a choice like a mulligan waiting for player 1
    waitForP1Action: () =>
      waitUntil('player 1 to be able to act', () => {
        const interaction = game().interaction;
        if (interaction.getState() === INTERACTION_STATES.CHOOSING_CARDS) {
          return interaction
            .getContext<'choosing_cards'>()
            .ctx.serialize()
            .players.includes(p1().id);
        }
        return (
          game().turnSystem.initiativePlayer.equals(p1()) &&
          interaction.getState() === INTERACTION_STATES.IDLE &&
          game().gamePhaseSystem.getState() === GAME_PHASES.MAIN
        );
      }),
    findInHand: (blueprintId: string) =>
      p1().cardManager.hand.find(c => c.blueprintId === blueprintId)!
  };
};

describe('tutorial missions', () => {
  it.each(missions.map(m => m.id))(
    '%s starts on step 0 without errors',
    async id => {
      const m = await startMission(id);
      await m.waitForP1Action();
      expect(m.step()).toBe(0);
      expect(m.errors).toEqual([]);
    }
  );

  it('basics: plays to free play, every step can be rebuilt by a retry, retrying free play restores the board, and its AI plays', async () => {
    const m = await startMission('basics');
    const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
    const p1Id = () => m.p1().id;
    const firstMinionId = () => m.meta().firstMinionId as string;
    const secondMinionId = () => m.meta().secondMinionId as string;
    const enemyOnLeft = () =>
      m.p2().boardSide.leftBattlefield.spaces[1].card!.id;
    const emptyLeftIndex = () =>
      m.p1().boardSide.leftBattlefield.spaces.find(space => space.isEmpty)!
        .index;
    const play = async (cardId: string) => {
      m.dispatch({
        type: 'declarePlayCard',
        payload: { playerId: p1Id(), id: cardId }
      });
      await m.waitForState(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      const space = m.p1().boardSide.base.find(space => space.isEmpty)!;
      m.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1Id(), id: space.id }
      });
    };

    // 0: move the first minion
    await m.waitForP1Turn();
    await m.act({
      type: 'move',
      payload: {
        playerId: p1Id(),
        cardId: firstMinionId(),
        zone: LEFT,
        index: 1
      }
    });
    // 1: the opponent moves in, score
    await m.waitForStep(1);
    await m.waitForP1Turn();
    m.dispatch({
      type: 'score',
      payload: { playerId: p1Id(), minionId: firstMinionId() }
    });
    // 2: the opponent scores, pass
    await m.waitForStep(2);
    for (const index of [1, 2, 3]) await m.enterBox(index);
    await m.waitForP1Turn();
    m.dispatch({ type: 'pass', payload: { playerId: p1Id() } });
    // 3: the turn ends, play the drawn minion
    await m.waitForStep(3);
    await m.enterBox(1);
    await m.waitForP1Turn();
    await play(m.p1().cardManager.hand[0].id);
    await m.waitForP1Turn();
    // 4: the opponent plays a minion, move the second minion
    await m.waitForStep(4);
    await m.waitForP1Turn();
    await waitUntil(
      'enemy minion in base',
      () => !!m.p2().boardSide.base[2].card
    );
    m.dispatch({
      type: 'move',
      payload: {
        playerId: p1Id(),
        cardId: secondMinionId(),
        zone: LEFT,
        index: emptyLeftIndex()
      }
    });
    // 5: the opponent scores, attack it with the first minion
    await m.waitForStep(5);
    await waitUntil(
      'enemy exhausted',
      () => !!m.p2().boardSide.leftBattlefield.spaces[1].card?.isExhausted
    );
    await m.waitForP1Turn();
    m.dispatch({
      type: 'declareAttack',
      payload: {
        playerId: p1Id(),
        attackerId: firstMinionId(),
        targetId: enemyOnLeft()
      }
    });
    // 6: the opponent moves in again, attack it with the second minion
    await m.waitForStep(6);
    await m.enterBox(2);
    await waitUntil(
      'enemy moved in',
      () => !!m.p2().boardSide.leftBattlefield.spaces[1].card
    );
    await m.waitForP1Turn();
    m.dispatch({
      type: 'declareAttack',
      payload: {
        playerId: p1Id(),
        attackerId: secondMinionId(),
        targetId: enemyOnLeft()
      }
    });
    // 7: play the Silverguard Knight, move it and score
    await m.waitForStep(7);
    await m.enterBox(1);
    await waitUntil(
      'knight in hand',
      () => !!m.findInHand('tutorial-silverguard-knight')
    );
    await m.waitForP1Turn();
    const knightId = m.findInHand('tutorial-silverguard-knight').id;
    await play(knightId);
    await m.waitForP1Turn();
    await m.act({
      type: 'move',
      payload: {
        playerId: p1Id(),
        cardId: knightId,
        zone: LEFT,
        index: emptyLeftIndex()
      }
    });
    await m.waitForP1Turn();
    await m.act({
      type: 'score',
      payload: { playerId: p1Id(), minionId: knightId }
    });
    // 8: pass to end the turn
    await m.waitForStep(8);
    await m.waitForP1Turn();
    m.dispatch({ type: 'pass', payload: { playerId: p1Id() } });
    // 9: free play, the opponent gets reinforcements
    await m.waitForStep(9);
    const boardAtFreePlay = () => ({
      p1Hand: m
        .p1()
        .cardManager.hand.map(card => card.blueprintId)
        .sort(),
      p1Board: m
        .p1()
        .minions.map(card => `${card.blueprintId}@${card.position?.id}`)
        .sort(),
      p2Board: m
        .p2()
        .minions.map(card => `${card.blueprintId}@${card.position?.id}`)
        .sort(),
      vp: [m.p1().victoryPoints, m.p2().victoryPoints]
    });
    await waitUntil('reinforcements', () => m.p2().minions.length === 2);
    await waitUntil(
      'knight in hand',
      () => !!m.findInHand('tutorial-silverguard-knight')
    );
    const expectedBoard = boardAtFreePlay();
    expect(m.tutorial.objective).toBe('Get <b>1 more Victory Point</b> to win');
    expect(expectedBoard.p2Board).toEqual([
      'bloodbound-executor@p2-base-0',
      'bloodbound-shaman@p2-base-1'
    ]);

    await waitUntil('every replay check', () => m.replayChecks.length === 10);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);

    await m.tutorial.retry();
    await waitUntil(
      'reinforcements after retry',
      () => m.p2().minions.length === 2
    );
    await waitUntil(
      'knight after retry',
      () => !!m.findInHand('tutorial-silverguard-knight')
    );
    expect(boardAtFreePlay()).toEqual(expectedBoard);
    expect(m.tutorial.objective).toBe('Get <b>1 more Victory Point</b> to win');
    await waitUntil(
      'replay check after retry',
      () => m.replayChecks.length === 11
    );
    expect(m.replayChecks.at(-1)).toMatchObject({ stepId: 9, matches: true });

    // the opponent's AI, started again by the retry, plays the Invader it drew and brings its minions
    // to the battlefield: each of its actions gives the initiative back, and the player passes
    while (m.p2().minionsInLeftBattlefield.length < 3) {
      await m.waitForP1Turn();
      await m.act({ type: 'pass', payload: { playerId: p1Id() } });
    }
    expect(
      m
        .p2()
        .minionsInLeftBattlefield.map(card => card.blueprintId)
        .sort()
    ).toEqual([
      'bloodbound-executor',
      'bloodbound-invader',
      'bloodbound-shaman'
    ]);
    expect(m.errors).toEqual([]);
  }, 60_000);
});
