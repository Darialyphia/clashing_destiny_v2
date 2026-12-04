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

  it('basics (The Outpost): plays to the puzzle, every step can be rebuilt by a retry, and a retried puzzle can be won', async () => {
    const m = await startMission('basics');
    const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
    const p1Id = () => m.p1().id;
    const onBoard = (player: ReturnType<typeof m.p1>, blueprintId: string) =>
      player.minions.find(minion => minion.blueprintId === blueprintId)!;
    const lieutenant = () => onBoard(m.p1(), 'tutorial-lieutenant');
    const influence = () => [
      m.p1().boardSide.leftBattlefield.commandmentScore,
      m.p2().boardSide.leftBattlefield.commandmentScore
    ];
    const vp = () => [m.p1().victoryPoints, m.p2().victoryPoints];
    const emptyLeftIndex = () =>
      m.p1().boardSide.leftBattlefield.spaces.find(space => space.isEmpty)!
        .index;
    const move = (cardId: string) =>
      m.act({
        type: 'move',
        payload: { playerId: p1Id(), cardId, zone: LEFT, index: emptyLeftIndex() }
      });
    const score = (minionId: string) =>
      m.act({ type: 'score', payload: { playerId: p1Id(), minionId } });
    const pass = () => m.act({ type: 'pass', payload: { playerId: p1Id() } });
    const attack = (attackerId: string, targetId: string) =>
      m.act({
        type: 'declareAttack',
        payload: { playerId: p1Id(), attackerId, targetId }
      });
    const play = async (cardId: string) => {
      m.dispatch({
        type: 'declarePlayCard',
        payload: { playerId: p1Id(), id: cardId }
      });
      await m.waitForState(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await m.act({
        type: 'selectSpaceOnBoard',
        payload: {
          playerId: p1Id(),
          id: m.p1().boardSide.base.find(space => space.isEmpty)!.id
        }
      });
    };

    // turn 1: the Lieutenant in the Base, an Xaan Initiate on the battlefield
    await m.waitForP1Turn();
    expect(m.p1().minionsInBase.map(c => c.blueprintId)).toEqual([
      'tutorial-lieutenant'
    ]);
    expect(m.p2().minionsInLeftBattlefield.map(c => c.blueprintId)).toEqual([
      'tutorial-xaan-initiate'
    ]);
    // 0: move the Lieutenant to the battlefield
    await move(lieutenant().id);
    // 1: Kaleos waits, score
    await m.waitForStep(1);
    await m.waitForP1Turn();
    await score(lieutenant().id);
    // 2: the Initiate scores too: a tie. Pass
    await m.waitForStep(2);
    await m.enterBox(1);
    await m.waitForP1Turn();
    expect(influence()).toEqual([2, 2]);
    await m.enterBox(2);
    await pass();
    // 3: Kaleos passes, the turn ends without a Victory Point
    await m.waitForStep(3);
    await waitUntil('turn 2', () => m.game().turnSystem.elapsedTurns === 1);
    expect(vp()).toEqual([0, 0]);

    // turn 2, Kaleos acts first: his Initiate scores, and an Adept is drawn. Play it to the Base
    await m.waitForP1Turn();
    expect(influence()).toEqual([0, 2]);
    const adeptId = m.findInHand('tutorial-windblade-adept').id;
    await play(adeptId);
    // 4: Kaleos plays a Shrine Keeper, score with the Lieutenant
    await m.waitForStep(4);
    await waitUntil('keeper in base', () => m.p2().minionsInBase.length === 1);
    await m.waitForP1Turn();
    await score(lieutenant().id);
    // 5: the Keeper moves in, move the Adept in
    await m.waitForStep(5);
    await waitUntil(
      'keeper on the battlefield',
      () => m.p2().minionsInLeftBattlefield.length === 2
    );
    await m.waitForP1Turn();
    await move(adeptId);
    // 6: the Keeper scores, attack it while it's exhausted
    await m.waitForStep(6);
    await waitUntil('keeper scored', () => influence()[1] === 6);
    await m.waitForP1Turn();
    await attack(adeptId, onBoard(m.p2(), 'tutorial-shrine-keeper').id);
    // 7: the Keeper is destroyed but its influence stays. Kaleos passes, pass: he wins the turn
    await m.waitForStep(7);
    expect(m.p2().minions.map(c => c.blueprintId)).toEqual([
      'tutorial-xaan-initiate'
    ]);
    expect(influence()).toEqual([2, 6]);
    await m.waitForP1Turn();
    await m.enterBox(2);
    await pass();
    await m.waitForStep(8);
    expect(vp()).toEqual([0, 1]);

    // turn 3, the player acts first: score with both, 4 against 2, and pass
    await m.waitForP1Turn();
    await score(lieutenant().id);
    // 9: the Initiate scores, score with the Adept
    await m.waitForStep(9);
    await m.waitForP1Turn();
    await score(adeptId);
    // 10: Kaleos passes, pass: the player wins the turn
    await m.waitForStep(10);
    await m.waitForP1Turn();
    expect(influence()).toEqual([4, 2]);
    await pass();
    await m.waitForStep(11);
    expect(vp()).toEqual([1, 1]);

    // 11, turn 4, Kaleos acts first: the puzzle. Kaleos's AI brings an Initiate and a Shrine Keeper
    const boardAtPuzzle = () => ({
      p1Hand: m.p1().cardManager.hand.map(card => card.blueprintId),
      p1Board: m
        .p1()
        .minions.map(card => `${card.blueprintId}@${card.position?.id}`)
        .sort(),
      vp: vp()
    });
    const knightInHand = () => m.findInHand('tutorial-silverguard-knight');
    await waitUntil('knight in hand', () => !!knightInHand());
    const expectedBoard = boardAtPuzzle();
    expect(expectedBoard.p1Hand).toEqual(['tutorial-silverguard-knight']);
    expect(m.tutorial.objective).toBe(
      'Have more influence than Kaleos when the turn ends'
    );
    await waitUntil('every replay check', () => m.replayChecks.length === 12);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);

    // plays the player's actions in order, then passes until the game ends.
    // An action waits for its condition, if any, passing meanwhile
    const isGameOver = () =>
      m.game().gamePhaseSystem.getState() === GAME_PHASES.GAME_END;
    const playPuzzle = async (
      actions: Array<{ when?: () => boolean; run: () => Promise<void> }>
    ) => {
      for (const action of actions) {
        await m.waitForP1Turn();
        while (action.when && !action.when()) {
          await pass();
          await m.waitForP1Turn();
        }
        await action.run();
      }
      while (!isGameOver()) {
        await waitUntil(
          'player 1 turn or game over',
          () =>
            isGameOver() ||
            (m.game().turnSystem.initiativePlayer.equals(m.p1()) &&
              m.game().gamePhaseSystem.getState() === GAME_PHASES.MAIN)
        );
        if (!isGameOver()) await pass();
      }
    };
    const knightId = () => knightInHand()?.id;
    const knightOnBoard = () => onBoard(m.p1(), 'tutorial-silverguard-knight');
    const puzzleKeeper = () =>
      m
        .p2()
        .minionsInLeftBattlefield.find(
          card => card.blueprintId === 'tutorial-shrine-keeper'
        );

    // careless: score with everyone. The Keeper scores 4, Kaleos wins 8 to 7
    await playPuzzle([
      { run: () => score(lieutenant().id) },
      { run: () => score(adeptId) },
      { run: () => play(knightId()!) },
      { run: () => move(knightOnBoard().id) },
      { run: () => score(knightOnBoard().id) }
    ]);
    expect(influence()).toEqual([7, 8]);
    expect(m.game().gamePhaseSystem.winners.map(p => p.id)).toEqual(['p2']);

    await m.tutorial.retry();
    await waitUntil('knight after retry', () => !!knightInHand());
    expect(boardAtPuzzle()).toEqual(expectedBoard);
    expect(m.tutorial.objective).toContain('before it scores');
    await waitUntil(
      'replay check after retry',
      () => m.replayChecks.length === 13
    );
    expect(m.replayChecks.at(-1)).toMatchObject({ stepId: 11, matches: true });

    // careful: strike the Keeper before it scores, then score with the others
    await playPuzzle([
      { run: () => play(knightId()!) },
      {
        when: () => !!puzzleKeeper(),
        run: () => attack(adeptId, puzzleKeeper()!.id)
      },
      { run: () => move(knightOnBoard().id) },
      { run: () => score(lieutenant().id) },
      { run: () => score(knightOnBoard().id) }
    ]);
    expect(influence()).toEqual([5, 4]);
    expect(m.game().gamePhaseSystem.winners.map(p => p.id)).toEqual(['p1']);
    expect(m.errors).toEqual([]);
  }, 60_000);
});
