// Runs tutorial missions in the engine only, without a browser: seconds instead of minutes.
// It has to live in packages/engine/__test__/ to run (vitest only includes that folder), see SKILL.md.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  TutorialV2,
  type TutorialReplayCheckResult
} from '../src/tutorial/v2/tutorial';
import { missions } from '../../client/src/pages/missions/index';
import { AISystem } from '../src/ai/ai.system';
import { GAME_PHASES, INTERACTION_STATES } from '../src/game/game.enums';
import { CARD_KINDS, CARD_LOCATIONS } from '../src/card/card.enums';
import type { ArtifactCard } from '../src/card/entities/artifact.entity';
import type { SerializedInput } from '../src/input/input-system';
import type { BattlefieldZone } from '../src/tutorial/v2/tutorial-goals';

// nobody is watching: skip the pauses that let the player follow (the tutorial AI's delay before each move, and the
// ones between scripted moves). Shorter waits are the engine letting things settle, they stay
const LONGEST_SETTLE_MS = 50;
vi.mock('@game/shared', async importOriginal => {
  const shared = await importOriginal<typeof import('@game/shared')>();
  return {
    ...shared,
    waitFor: (ms: number) => shared.waitFor(ms > LONGEST_SETTLE_MS ? 0 : ms)
  };
});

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
  // hovers wait for mouse events on the document, which never come here: tests complete those steps directly
  (globalThis as any).document ??= {
    addEventListener() {},
    removeEventListener() {}
  };
  const fakeClient = {
    // everything is shown at once
    isUpToDate: true,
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
    const firstActionIndex = boxes.findIndex(box => !box.canManuallyAdvance);
    const lastIndex =
      ctx.retryCount === 0
        ? 0
        : firstActionIndex === -1
          ? boxes.length
          : firstActionIndex;
    for (const box of boxes.slice(0, lastIndex + 1)) {
      await box.onEnter?.(ctx);
    }
  });
  const errors: unknown[] = [];
  await tutorial.initialize(fakeClient as any);
  const collectErrors = () =>
    tutorial.ctx.game.on('game.error' as any, (e: any) =>
      errors.push(e.data.error)
    );
  collectErrors();
  tutorial.onNewGame(() => {
    collectErrors();
  });
  await tutorial.start();

  const game = () => tutorial.ctx.game;
  const p1 = () => game().playerSystem.player1;
  const step = () => tutorial.currentStep.id;
  // player 1's turn, or a choice like a mulligan waiting for player 1
  const canP1Act = () => {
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
  };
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
    // one check per step so far. Only before any retry, which adds another one
    waitForReplayChecks: () =>
      waitUntil(
        'every replay check',
        () => replayChecks.length === Number(step()) + 1
      ),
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
    canP1Act,
    // player 1's turn, or a choice like a mulligan waiting for player 1
    waitForP1Action: () => waitUntil('player 1 to be able to act', canP1Act),
    findInHand: (blueprintId: string) =>
      p1().cardManager.hand.find(c => c.blueprintId === blueprintId)!
  };
};

type Mission = Awaited<ReturnType<typeof startMission>>;
type Player = ReturnType<Mission['p1']>;

const battlefieldOf = (player: Player, zone: BattlefieldZone) =>
  zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
    ? player.boardSide.leftBattlefield
    : player.boardSide.rightBattlefield;

// the player's inputs, dispatched through the step's validation. Moves go to the left battlefield, unless told otherwise
const playerActions = (m: Mission) => {
  const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
  const p1Id = () => m.p1().id;
  const onBoard = (player: Player, blueprintId: string) =>
    player.minions.find(minion => minion.blueprintId === blueprintId)!;
  const emptyIndex = (zone: BattlefieldZone) =>
    battlefieldOf(m.p1(), zone).spaces.find(space => space.isEmpty)!.index;
  const emptyBaseId = () =>
    m.p1().boardSide.base.find(space => space.isEmpty)!.id;
  return {
    onBoard,
    influence: () => [
      m.p1().boardSide.leftBattlefield.commandmentScore,
      m.p2().boardSide.leftBattlefield.commandmentScore
    ],
    vp: () => [m.p1().victoryPoints, m.p2().victoryPoints],
    move: (cardId: string, zone: BattlefieldZone = LEFT) =>
      m.act({
        type: 'move',
        payload: { playerId: p1Id(), cardId, zone, index: emptyIndex(zone) }
      }),
    retreat: (cardId: string) => {
      const space = m.p1().boardSide.base.find(space => space.isEmpty)!;
      return m.act({
        type: 'move',
        payload: {
          playerId: p1Id(),
          cardId,
          zone: CARD_LOCATIONS.BASE,
          index: space.index
        }
      });
    },
    score: (minionId: string) =>
      m.act({ type: 'score', payload: { playerId: p1Id(), minionId } }),
    pass: () => m.act({ type: 'pass', payload: { playerId: p1Id() } }),
    attack: (attackerId: string, targetId: string) =>
      m.act({
        type: 'declareAttack',
        payload: { playerId: p1Id(), attackerId, targetId }
      }),
    // a minion to the first empty space of the Base, then its On Enter target if it has one
    play: async (cardId: string, targetId?: string) => {
      m.dispatch({
        type: 'declarePlayCard',
        payload: { playerId: p1Id(), id: cardId }
      });
      await m.waitForState(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      if (!targetId) {
        await m.act({
          type: 'selectSpaceOnBoard',
          payload: { playerId: p1Id(), id: emptyBaseId() }
        });
        return;
      }
      m.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1Id(), id: emptyBaseId() }
      });
      await m.waitForState(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await m.act({
        type: 'selectCardOnBoard',
        payload: { playerId: p1Id(), cardId: targetId }
      });
    },
    playSpell: async (cardId: string, targetId: string) => {
      m.dispatch({
        type: 'declarePlayCard',
        payload: { playerId: p1Id(), id: cardId }
      });
      await m.waitForState(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await m.act({
        type: 'selectCardOnBoard',
        payload: { playerId: p1Id(), cardId: targetId }
      });
    }
  };
};

type PuzzleAction = { when?: () => boolean; run: () => Promise<void> };

const isMinionCard = (card: { blueprint: { kind: string } }) =>
  card.blueprint.kind === CARD_KINDS.MINION;

const isGameOver = (m: Mission) =>
  m.game().gamePhaseSystem.getState() === GAME_PHASES.GAME_END;

// waits until player 1 can act or the game is over: true when player 1 can act
const waitForP1TurnOrGameOver = async (m: Mission) => {
  await waitUntil(
    'player 1 turn or game over',
    () =>
      isGameOver(m) ||
      (m.game().turnSystem.initiativePlayer.equals(m.p1()) &&
        m.game().interaction.getState() === INTERACTION_STATES.IDLE &&
        m.game().gamePhaseSystem.getState() === GAME_PHASES.MAIN)
  );
  return !isGameOver(m);
};

/**
 * Free play against the tutorial AI: plays the player's actions in order, then passes until `until` is true
 * (the game is over by default). An action waits for its condition, if any, passing meanwhile.
 */
const playFreePlay = async (
  m: Mission,
  actions: PuzzleAction[],
  until: () => boolean = () => isGameOver(m)
) => {
  const pass = () => m.act({ type: 'pass', payload: { playerId: m.p1().id } });
  for (const action of actions) {
    await m.waitForP1Turn();
    while (action.when && !action.when()) {
      await pass();
      await m.waitForP1Turn();
    }
    await action.run();
  }
  while (!until()) {
    if (await waitForP1TurnOrGameOver(m)) {
      if (until()) break;
      await pass();
    }
  }
};

// The nth copy of a card, wherever it is, counting from 0 in the order the copies were created
const nthCard = (player: Player, blueprintId: string, n = 0) =>
  player.game.cardSystem.cards.filter(
    card => card.blueprintId === blueprintId && card.player.equals(player)
  )[n] as any;

const describeBoard = (m: Mission) => {
  const minions = (player: Player) =>
    player.minions
      .map(
        (c: any) =>
          `${c.id}@${c.location}:${c.remainingHp}hp${c.isExhausted ? '(x)' : ''}`
      )
      .join(', ');
  const { influence, vp } = playerActions(m);
  return `${minions(m.p1())} | ${minions(m.p2())} | influence ${influence()} | vp ${vp()}`;
};

// Supply Lines: player 1's answer to the per-turn replace, by blueprint id
const replaceCards = async (m: Mission, blueprintIds: string[]) => {
  await m.waitForP1Action();
  const choices = m
    .game()
    .interaction.getContext<'choosing_cards'>()
    .ctx.getChoices(m.p1())
    .map(choice => choice.card);
  const indices = choices
    .map((card, index) =>
      blueprintIds.includes(card.blueprintId) ? index : -1
    )
    .filter(index => index >= 0);
  await m.act({
    type: 'chooseCards',
    payload: { playerId: m.p1().id, indices }
  });
};

const isChoosingCards = (m: Mission) =>
  m.game().interaction.getState() === INTERACTION_STATES.CHOOSING_CARDS;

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

  it('basics (The Battlefield): plays the guided turn, a retried exercise and a retried skirmish to a win', async () => {
    const m = await startMission('basics');
    const { move, score, pass, attack, influence, vp } = playerActions(m);
    const lancer = (n = 0) => nthCard(m.p1(), 'tutorial-outpost-lancer', n);
    const striker = () => nthCard(m.p1(), 'tutorial-outpost-striker');
    const guard = () => nthCard(m.p1(), 'tutorial-outpost-guard');
    const initiate = () => nthCard(m.p2(), 'tutorial-xaan-initiate');
    const watcher = () => nthCard(m.p2(), 'tutorial-xaan-watcher');
    const blade = () => nthCard(m.p2(), 'tutorial-xaan-blade');

    // 1A. 0: score with the Lancer on the battlefield
    await m.waitForP1Turn();
    await score(lancer().id);
    // 1: the Initiate scores too, a tie. Move the second Lancer in
    await m.waitForStep(1);
    await waitUntil('a tie', () => influence()[1] === 2);
    await m.waitForP1Turn();
    expect(influence()).toEqual([2, 2]);
    await move(lancer(1).id);
    // 2: Kaleos passes, score with it
    await m.waitForStep(2);
    await m.waitForP1Turn();
    await score(lancer(1).id);
    // 3: Kaleos passes again, pass: the turn is won
    await m.waitForStep(3);
    await m.waitForP1Turn();
    expect(influence()).toEqual([4, 2]);
    await pass();
    // 4: only read
    await m.waitForStep(4);
    expect(vp()).toEqual([1, 0]);
    await m.waitForReplayChecks();

    // 5, 1B: scoring with everyone is a tie, the exercise has to be tried again
    await m.tutorial.next();
    const exerciseBoard = describeBoard(m);
    const isDecided = () => m.tutorial.status === 'failed' || m.step() !== 5;
    await playFreePlay(
      m,
      [{ run: () => score(lancer().id) }, { run: () => score(striker().id) }],
      isDecided
    );
    expect(m.tutorial.status).toBe('failed');
    expect(vp()).toEqual([0, 0]);
    expect(m.tutorial.currentStep.getFailureReason?.(m.tutorial.ctx)).toContain(
      'before it scores'
    );
    await m.tutorial.retry();
    expect(describeBoard(m)).toBe(exerciseBoard);
    // the Striker destroys the Initiate before it scores
    await playFreePlay(
      m,
      [
        { run: () => attack(striker().id, initiate().id) },
        { run: () => score(lancer().id) }
      ],
      isDecided
    );
    expect(m.step()).toBe(6);
    expect(vp()).toEqual([1, 0]);

    // 7, 1C: the skirmish. Only scoring loses it, the Blade destroys what has scored
    await m.tutorial.next();
    const skirmishBoard = describeBoard(m);
    const survives = (minion: { location: unknown }) =>
      minion.location === CARD_LOCATIONS.LEFT_BATTLEFIELD;
    while (!isGameOver(m)) {
      if (!(await waitForP1TurnOrGameOver(m))) break;
      const next = [lancer(), striker(), guard()].find(
        minion => survives(minion) && !minion.isExhausted
      );
      await (next ? score(next.id) : pass());
    }
    expect(vp()[0]).toBeLessThan(2);
    expect(m.game().gamePhaseSystem.winners.map(p => p.id)).not.toEqual(['p1']);

    await m.tutorial.retry();
    expect(describeBoard(m)).toBe(skirmishBoard);
    expect(m.tutorial.objective).toContain('Hint');
    // turn 1: trade minions with everyone, nobody scores
    const turn = (n: number) => m.game().turnSystem.elapsedTurns === n;
    await playFreePlay(
      m,
      [
        { run: () => attack(lancer().id, watcher().id) },
        { run: () => attack(striker().id, initiate().id) },
        { run: () => attack(guard().id, blade().id) }
      ],
      () => turn(1)
    );
    expect(vp()).toEqual([0, 0]);
    // turns 2 and 3: the Guard outlives them and scores
    await playFreePlay(m, [{ run: () => score(guard().id) }], () => turn(2));
    expect(vp()).toEqual([1, 0]);
    await playFreePlay(m, [{ run: () => score(guard().id) }]);
    expect(vp()).toEqual([2, 0]);
    expect(m.game().gamePhaseSystem.winners.map(p => p.id)).toEqual(['p1']);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('steel-and-shadow (Cards and Mana): turn 1 needs its mana spent, and so do the next ones', async () => {
    const m = await startMission('steel-and-shadow');
    const { play, move, score, pass, vp } = playerActions(m);
    const mana = () => m.p1().mana;
    const affordable = () =>
      m
        .p1()
        .cardManager.hand.filter(
          (card: any) => isMinionCard(card) && card.manaCost <= mana()
        )
        .sort((a: any, b: any) => b.manaCost - a.manaCost);
    const hasRoomToMove = () =>
      m.p1().boardSide.leftBattlefield.spaces.some(space => space.isEmpty);
    // one action of a player who plays minions when `buys`, moves them in, then scores
    const actOnce = async (buys: boolean) => {
      const [card] = buys ? affordable() : [];
      if (card && m.p1().boardSide.base.some(space => space.isEmpty)) {
        return play(card.id);
      }
      const mover = m.p1().minionsInBase.find(c => c.canMoveManually);
      if (mover && hasRoomToMove()) return move(mover.id);
      const scorer = m.p1().minionsInLeftBattlefield.find(c => !c.isExhausted);
      return scorer ? score(scorer.id) : pass();
    };
    const playUntil = async (buys: boolean, until: () => boolean) => {
      while (!until()) {
        await waitUntil(
          'player 1 turn, or the end of the attempt',
          () => until() || m.canP1Act()
        );
        if (until()) break;
        if (isChoosingCards(m)) await replaceCards(m, []);
        else await actOnce(buys);
      }
    };

    await m.waitForP1Turn();
    expect(mana()).toBe(10);
    await play(m.findInHand('tutorial-outpost-cavalier').id);
    await m.waitForStep(1);
    expect(mana()).toBe(6);

    // turn 1: the Cavalier alone isn't enough
    const isTurnDecided = () => m.tutorial.status === 'failed' || m.step() > 1;
    await playUntil(false, isTurnDecided);
    expect(m.tutorial.status).toBe('failed');
    expect(m.tutorial.currentStep.getFailureReason?.(m.tutorial.ctx)).toContain(
      '6 mana'
    );
    await m.tutorial.retry();
    expect(mana()).toBe(6);
    await playUntil(true, isTurnDecided);
    await m.waitForStep(2);
    expect(vp()).toEqual([1, 0]);

    // turn 2: the Champion couldn't be afforded, it's there to be replaced
    await waitUntil('the replace', () => m.canP1Act());
    const kept = m.p1().cardManager.hand.map((c: any) => c.blueprintId);
    expect(kept).toContain('tutorial-outpost-champion');
    await replaceCards(m, ['tutorial-outpost-champion']);
    await m.waitForStep(3);
    expect(m.p1().cardManager.hand).toHaveLength(5);
    expect(mana()).toBe(10);
    // the AI starts with the last text
    await m.enterBox(2);

    // a player who never buys anything again loses
    await playUntil(false, () => isGameOver(m));
    expect(vp()[0]).toBeLessThan(2);
    expect(m.game().gamePhaseSystem.winners.map(p => p.id)).not.toEqual(['p1']);

    await m.tutorial.retry();
    expect(m.p1().cardManager.hand).toHaveLength(5);
    expect(m.tutorial.objective).toContain('Hint');
    await playUntil(true, () => isGameOver(m));
    expect(vp()[0]).toBe(2);
    expect(m.game().gamePhaseSystem.winners.map(p => p.id)).toEqual(['p1']);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('two-fronts (Two Battlefields): both sides need minions, in the exercise and in the skirmish', async () => {
    const m = await startMission('two-fronts');
    const { move, retreat, score, pass, play, vp } = playerActions(m);
    const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
    const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
    const mine = (blueprintId: string) =>
      m.p1().minions.find(c => c.blueprintId === blueprintId)!;
    const isFailed = () => m.tutorial.status === 'failed';
    // moves the Recruit and the Striker, scores with everyone, then ends the turn
    const split = async (
      recruit: BattlefieldZone,
      striker: BattlefieldZone
    ) => {
      const actions = [
        () => move(mine('tutorial-outpost-recruit').id, recruit),
        () => move(mine('tutorial-outpost-striker').id, striker),
        () => score(mine('tutorial-outpost-lancer').id),
        () => score(mine('tutorial-outpost-recruit').id),
        () => score(mine('tutorial-outpost-striker').id)
      ];
      for (const action of actions) {
        await m.waitForP1Turn();
        await action();
      }
      while (!isFailed() && m.step() === 0) {
        await waitUntil(
          'player 1 turn, or the end of the turn',
          () => isFailed() || m.step() > 0 || m.canP1Act()
        );
        if (!isFailed() && m.step() === 0) await pass();
      }
    };

    await m.waitForP1Turn();
    // a minion can't cross
    const lancer = mine('tutorial-outpost-lancer');
    expect(
      lancer.potentialMoveTargets.some(s => s.position.zone === RIGHT)
    ).toBe(false);
    await split(LEFT, RIGHT);
    expect(isFailed()).toBe(true);
    expect(m.tutorial.currentStep.getFailureReason?.(m.tutorial.ctx)).toContain(
      '<b>6 to 2</b> on the left, <b>1 to 2</b> on the right'
    );
    await m.tutorial.retry();
    await split(RIGHT, RIGHT);
    await m.waitForStep(1);
    await m.tutorial.next();

    // the skirmish starts by giving up the left
    await waitUntil('the skirmish', () => m.step() === 2 && m.canP1Act());
    await waitUntil('Kaleos to be there', () => m.p2().mana === 3);
    expect(m.p1().mana).toBe(10);
    await retreat(mine('tutorial-outpost-lancer').id);
    await m.waitForStep(3);

    // plays all it can, sends its minions where `choose` says, and scores
    const playSkirmish = async (choose: () => BattlefieldZone) => {
      const hasRoom = (zone: BattlefieldZone) =>
        battlefieldOf(m.p1(), zone).spaces.some(space => space.isEmpty);
      while (!isGameOver(m)) {
        await waitUntil(
          'player 1 to act, or the end',
          () => isGameOver(m) || m.canP1Act()
        );
        if (isGameOver(m)) break;
        if (isChoosingCards(m)) {
          await replaceCards(m, []);
          continue;
        }
        const [card] = m
          .p1()
          .cardManager.hand.filter(
            (c: any) => isMinionCard(c) && c.manaCost <= m.p1().mana
          )
          .sort((a: any, b: any) => b.manaCost - a.manaCost);
        const mover = m.p1().minionsInBase.find(c => c.canMoveManually);
        const scorer = m.p1().minionsInBattlefield.find(c => !c.isExhausted);
        const zone = choose();
        if (card && m.p1().boardSide.base.some(space => space.isEmpty)) {
          await play(card.id);
        } else if (mover && hasRoom(zone)) await move(mover.id, zone);
        else if (scorer) await score(scorer.id);
        else await pass();
      }
      if (process.env.SIM_LOG) {
        console.info(`two battlefields: ${vp()} on turn`, turnOf(m));
      }
    };
    const turnOf = (mission: Mission) =>
      mission.game().turnSystem.elapsedTurns + 1;
    // what a side has there, once its ready minions have scored
    const potential = (player: Player, zone: BattlefieldZone) =>
      battlefieldOf(player, zone).commandmentScore +
      player.minionsInBattlefield
        .filter(c => c.location === zone && !c.isExhausted)
        .reduce((total, c) => total + c.commandment, 0);
    const lead = (zone: BattlefieldZone) =>
      potential(m.p1(), zone) - potential(m.p2(), zone);
    const winners = () =>
      m.game().gamePhaseSystem.winners.map(player => player.id);

    for (const zone of [LEFT, RIGHT]) {
      await playSkirmish(() => zone);
      expect(winners()).not.toEqual(['p1']);
      await m.tutorial.retry();
      expect(vp()).toEqual([0, 0]);
      expect(m.p2().mana).toBe(3);
    }
    await playSkirmish(() => (lead(LEFT) < lead(RIGHT) ? LEFT : RIGHT));
    expect(winners()).toEqual(['p1']);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('supply-lines (More Mana, Less Mana): the Off-faction cards win a turn, the Reserve the next one', async () => {
    const m = await startMission('supply-lines');
    const { move, score, pass, play, influence, vp } = playerActions(m);
    const isFailed = () => m.tutorial.status === 'failed';
    // plays the cards of `list`, in order, then moves in and scores with the most influence first
    const playTurn = async (list: string[], isOver: () => boolean) => {
      const toPlay = [...list];
      while (!isOver()) {
        await waitUntil('player 1 to act, or the end', () => {
          return isOver() || m.canP1Act();
        });
        if (isOver()) break;
        const byInfluence = (cards: any[]) =>
          [...cards].sort((a, b) => b.commandment - a.commandment);
        const [mover] = byInfluence(
          m.p1().minionsInBase.filter(c => c.canMoveManually)
        );
        const [scorer] = byInfluence(
          m.p1().minionsInBattlefield.filter(c => !c.isExhausted)
        );
        const hasRoom = m
          .p1()
          .boardSide.leftBattlefield.spaces.some(space => space.isEmpty);
        const next = toPlay.shift();
        if (next) await play(m.findInHand(next).id);
        else if (mover && hasRoom) await move(mover.id);
        else if (scorer) await score(scorer.id);
        else await pass();
      }
    };

    // 3A
    await m.waitForP1Turn();
    expect(m.p1().cardManager.hand.map(c => c.manaSupply as number)).toEqual([
      2, 1, 2, 2, 1
    ]);
    expect(m.p1().mana).toBe(8);
    const isExerciseOver = () => isFailed() || m.step() > 0;
    for (const cards of [
      ['tutorial-outpost-captain', 'tutorial-outpost-lancer'],
      ['tutorial-outpost-champion']
    ]) {
      await playTurn(cards, isExerciseOver);
      expect(isFailed()).toBe(true);
      await m.tutorial.retry();
      await m.waitForP1Turn();
    }
    await playTurn(
      [
        'tutorial-songhai-deserter',
        'tutorial-songhai-deserter',
        'tutorial-outpost-lancer'
      ],
      isExerciseOver
    );
    await m.waitForStep(1);
    await m.tutorial.next();

    // 3B, the end of a lost turn: only the Quartermaster is accepted
    await waitUntil('the second game', () => m.step() === 2 && m.canP1Act());
    await waitUntil('its mana', () => m.p1().mana === 3);
    expect(influence()).toEqual([2, 6]);
    expect(vp()).toEqual([1, 0]);
    expect(
      m.dispatch({
        type: 'declarePlayCard',
        payload: {
          playerId: m.p1().id,
          id: m.findInHand('tutorial-outpost-lancer').id
        }
      })
    ).toMatchObject({ isValid: false });
    // both have already played a card this turn
    expect(m.p1().cardManager.hand).toHaveLength(4);
    expect(m.p2().cardManager.hand).toHaveLength(4);
    const quartermaster = m.findInHand('tutorial-quartermaster');
    await play(quartermaster.id);
    await m.waitForStep(3);
    expect(m.p1().cardManager.reserve.size).toBe(1);
    await m.waitForP1Turn();
    await move(quartermaster.id);
    await m.waitForP1Turn();
    await pass();

    // turn 2: the cards of the big turn can't be put back
    await m.waitForStep(4);
    await m.waitForP1Action();
    expect(vp()).toEqual([1, 1]);
    const argeonIndex = m
      .p1()
      .cardManager.hand.findIndex(
        c => c.blueprintId === 'tutorial-argeon-highmane'
      );
    expect(
      m.dispatch({
        type: 'chooseCards',
        payload: { playerId: m.p1().id, indices: [argeonIndex] }
      })
    ).toMatchObject({ isValid: false });
    await replaceCards(m, []);
    await m.waitForStep(5);
    expect(m.p1().cardManager.hand).toHaveLength(6);
    expect(m.p1().mana).toBe(12);
    // the last text starts Kaleos
    await m.enterBox(2);
    const winners = () =>
      m.game().gamePhaseSystem.winners.map(player => player.id);
    const isMatchOver = () => isGameOver(m);
    for (const cards of [
      [
        'tutorial-outpost-lancer',
        'tutorial-outpost-cavalier',
        'tutorial-outpost-captain'
      ],
      ['tutorial-outpost-champion', 'tutorial-outpost-cavalier']
    ]) {
      await playTurn(cards, isMatchOver);
      expect(winners()).not.toEqual(['p1']);
      await m.tutorial.retry();
      expect(m.p1().mana).toBe(12);
      // the retry enters the last text again, which starts Kaleos
      expect(vp()).toEqual([1, 1]);
    }
    await playTurn(
      process.env.ARGEON_FIRST
        ? ['tutorial-argeon-highmane', 'tutorial-outpost-cavalier']
        : ['tutorial-outpost-cavalier', 'tutorial-argeon-highmane'],
      isMatchOver
    );
    expect(winners()).toEqual(['p1']);
    expect(vp()).toEqual([2, 1]);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('artifacts-and-secrets (Artifacts and Secrets): the Banner, a Secret that is paid for, and one that is played around', async () => {
    const m = await startMission('artifacts-and-secrets');
    const { move, score, pass, onBoard } = playerActions(m);
    const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
    const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
    const isFailed = () => m.tutorial.status === 'failed';
    const reason = () =>
      m.tutorial.ctx.currentStep.getFailureReason?.(m.tutorial.ctx) ?? '';
    const payload = () => ({ playerId: m.p1().id });
    const scores = () =>
      [LEFT, RIGHT].map(zone => {
        const battlefield = battlefieldOf(m.p1(), zone);
        return [
          battlefield.commandmentScore,
          battlefield.opponentCommandmentScore
        ];
      });
    let last: number[][] = [];
    // plays the actions in order, then passes until the end of the turn
    const playTurn = async (
      actions: (() => Promise<void>)[],
      isOver: () => boolean
    ) => {
      const todo = [...actions];
      const canStop = () => isOver() || isFailed();
      while (!canStop()) {
        await waitUntil('player 1 to act, or the end', () => {
          return canStop() || m.canP1Act();
        });
        if (canStop()) break;
        last = scores();
        const next = todo.shift();
        await (next ?? pass)();
      }
    };
    // the first one that is ready, among several copies
    const ready = (blueprintId: string) =>
      m
        .p1()
        .minions.find(
          minion => minion.blueprintId === blueprintId && !minion.isExhausted
        );
    const scoreWith = (blueprintId: string) => async () => {
      const minion = ready(blueprintId);
      // it may have been destroyed
      await (minion ? score(minion.id) : pass());
    };
    const moveTo =
      (blueprintId: string, zone: typeof LEFT | typeof RIGHT) => () =>
        move(onBoard(m.p1(), blueprintId).id, zone);
    const playToBase = (blueprintId: string) => async () => {
      m.dispatch({
        type: 'declarePlayCard',
        payload: { ...payload(), id: m.findInHand(blueprintId).id }
      });
      await m.waitForState(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      const space = m.p1().boardSide.base.find(space => space.isEmpty)!;
      await m.act({
        type: 'selectSpaceOnBoard',
        payload: { ...payload(), id: space.id }
      });
    };

    // 5A: only the Banner is accepted, and it is only of use to the Lancer
    const RECRUIT = 'tutorial-outpost-recruit';
    const LANCER = 'tutorial-outpost-lancer';
    const STRIKER = 'tutorial-outpost-striker';
    const CAPTAIN = 'tutorial-outpost-captain';
    const CAVALIER = 'tutorial-outpost-cavalier';
    await waitUntil('the position', () => m.p1().mana === 4 && m.canP1Act());
    await playToBase('tutorial-war-banner')();
    await m.waitForStep(1);
    await m.enterBox(2);
    const banner = () =>
      m.game().cardSystem.cards.find(
        card => card.blueprintId === 'tutorial-war-banner'
      ) as ArtifactCard;
    const empower = (blueprintId: string) => async () => {
      const target = onBoard(m.p1(), blueprintId);
      m.dispatch({
        type: 'declareUseCardAbility',
        payload: {
          ...payload(),
          cardId: banner().id,
          abilityId: 'tutorial-war-banner-ability'
        }
      });
      await m.waitForState(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await m.act({
        type: 'selectCardOnBoard',
        payload: { ...payload(), cardId: target.id }
      });
      // Instant: Kaleos doesn't act
      expect(m.game().turnSystem.initiativePlayer.id).toBe(m.p1().id);
    };
    const everyone = [scoreWith(LANCER), scoreWith(RECRUIT), scoreWith(STRIKER)];
    const isBannerDone = () => m.step() > 1;
    for (const { actions, why } of [
      { actions: everyone, why: "didn't use" },
      { actions: [empower(RECRUIT), ...everyone], why: "hasn't scored yet" },
      {
        actions: [everyone[0], empower(LANCER), ...everyone.slice(1)],
        why: "hasn't scored yet"
      },
      { actions: [empower(LANCER)], why: 'could still act' }
    ]) {
      await playTurn(actions, isBannerDone);
      expect(isFailed()).toBe(true);
      expect(reason()).toContain(why);
      await m.tutorial.retry();
      await m.waitForP1Turn();
    }
    await playTurn([empower(LANCER), ...everyone], isBannerDone);
    await m.waitForStep(2);
    expect(banner().remainingDurability).toBe(1);
    await m.tutorial.next();

    // 5B: the Ward, on the left
    await waitUntil('the second game', () => m.step() === 3 && m.canP1Act());
    await waitUntil('its mana', () => m.p1().mana === 6);
    const placeWard = async (zone: typeof LEFT | typeof RIGHT) => {
      const side = zone === LEFT ? 'leftBattlefield' : 'rightBattlefield';
      const location = (m.p1().boardSide[side].locationCard ??
        m.p2().boardSide[side].locationCard)!;
      return m.dispatch({
        type: 'selectCardOnBoard',
        payload: { ...payload(), cardId: location.id }
      });
    };
    m.dispatch({
      type: 'declarePlayCard',
      payload: { ...payload(), id: m.findInHand('tutorial-hidden-ward').id }
    });
    await m.waitForState(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
    expect(await placeWard(RIGHT)).toMatchObject({ isValid: false });
    await placeWard(LEFT);
    await m.waitForStep(4);
    expect(m.p1().mana).toBe(5);
    await m.enterBox(1);
    const recruits = [scoreWith(RECRUIT), scoreWith(RECRUIT)];
    const isWardDone = () => m.step() > 4;
    for (const { actions, why } of [
      {
        actions: [
          playToBase(CAVALIER),
          moveTo(CAVALIER, RIGHT),
          scoreWith(CAVALIER),
          ...recruits
        ],
        why: '2 mana'
      },
      {
        actions: [
          playToBase(CAVALIER),
          ...recruits,
          moveTo(CAVALIER, RIGHT),
          scoreWith(CAVALIER)
        ],
        why: '2 mana'
      },
      { actions: recruits, why: 'mana</b> left' }
    ]) {
      await playTurn(actions, isWardDone);
      expect(isFailed()).toBe(true);
      expect(reason()).toContain(why);
      await m.tutorial.retry();
      await m.waitForP1Turn();
    }
    // the Lancer first in one try, the Recruits first in the other
    const lancer = [
      playToBase(LANCER),
      moveTo(LANCER, RIGHT),
      scoreWith(LANCER)
    ];
    await playTurn(
      process.env.RECRUITS_FIRST
        ? [...recruits, ...lancer]
        : [...lancer, ...recruits],
      isWardDone
    );
    await m.waitForStep(5);
    await m.tutorial.next();

    // 5C: the Snare takes the first one that scores
    await waitUntil('the third game', () => m.step() === 6 && m.canP1Act());
    await waitUntil('its Secret', () => {
      return !!m.p2().boardSide.leftBattlefield.secretCard;
    });
    await m.enterBox(2);
    const isMatchOver = () => isGameOver(m);
    const goRight = [moveTo(LANCER, RIGHT), scoreWith(LANCER)];
    const goLeft = [moveTo(LANCER, LEFT), scoreWith(LANCER)];
    for (const actions of [
      [scoreWith(RECRUIT), scoreWith(CAPTAIN), ...goRight],
      [scoreWith(RECRUIT), scoreWith(CAPTAIN), ...goLeft],
      [...goLeft, scoreWith(CAPTAIN), scoreWith(RECRUIT)]
    ]) {
      await playTurn(actions, isMatchOver);
      expect(isFailed()).toBe(true);
      expect(reason()).toContain('The Snare destroyed');
      await m.tutorial.retry();
      await m.waitForP1Turn();
    }
    await playTurn(
      [scoreWith(CAPTAIN), scoreWith(RECRUIT), ...goRight],
      isMatchOver
    );
    expect(last).toEqual([
      [4, 3],
      [2, 1]
    ]);
    expect(m.game().gamePhaseSystem.winners.map(({ id }) => id)).toEqual([
      'p1'
    ]);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('final-clash (The Match): another match after a defeat, against an easier Kaleos', async () => {
    const m = await startMission('final-clash');
    expect(m.game().config).toMatchObject({
      VICTORY_POINTS_TO_WIN: 7,
      MAX_TURNS: 8,
      SHUFFLE_DECK_ON_GAME_START: true,
      START_OF_GAME_MULLIGANED_CARDS: 3
    });
    await m.waitForP1Action();
    const handOf = (player: Player) =>
      player.cardManager.hand.map(c => c.blueprintId).join();
    const initiates = () =>
      m
        .game()
        .cardSystem.cards.filter(
          c => c.blueprintId === 'tutorial-xaan-initiate'
        ).length;
    const first = { hand: handOf(m.p1()), initiates: initiates() };
    await replaceCards(m, []);
    await m.waitForP1Action();
    m.dispatch({ type: 'surrender', payload: { playerId: m.p1().id } });
    await waitUntil('the defeat', () => m.tutorial.status === 'failed');

    await m.tutorial.retry();
    await m.waitForP1Action();
    expect(m.tutorial.status).toBe('in_progress');
    expect(handOf(m.p1())).not.toBe(first.hand);
    expect(initiates()).toBeLessThan(first.initiates);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 30_000);

  it('final-clash: can be won, and Kaleos never sits idle', async () => {
    // Kaleos's mistakes are random: the same ones every time here
    let seed = 1;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    });
    onTestFinished(() => random.mockRestore());
    const m = await startMission('final-clash');
    const oddities: string[] = [];
    const plays: number[] = [];
    // the passes of Kaleos while he still has something to do: what testers called unrealistic
    const watchKaleos = () => {
      m.game().on('game.input-start' as any, (event: any) => {
        const { name } = event.data.input;
        if (event.data.input.rawPayload.playerId !== m.p2().id) return;
        const turn = m.game().turnSystem.elapsedTurns + 1;
        if (name === 'declarePlayCard') plays.push(turn);
        if (name !== 'pass') return;
        const minion = m
          .p2()
          .cardManager.hand.find(
            c => c.kind === CARD_KINDS.MINION && c.canPlay()
          );
        if (minion) {
          oddities.push(`turn ${turn}: passes with ${minion.blueprintId}`);
        }
        // a score that changes nothing can wait: it would only exhaust the minion
        const scorer = m.p2().minionsInBattlefield.find(c => {
          const { commandmentScore, opponentCommandmentScore } = c.battlefield!;
          return (
            !c.isExhausted &&
            c.canScore &&
            commandmentScore <= opponentCommandmentScore &&
            commandmentScore + c.commandment >= opponentCommandmentScore
          );
        });
        if (scorer && m.game().turnSystem.willPassEndTurn) {
          oddities.push(`turn ${turn}: ends with a ready ${scorer.blueprintId}`);
        }
      });
    };
    let matches = 0;
    let hasWon = false;
    while (!hasWon && matches < 6) {
      matches++;
      plays.length = 0;
      watchKaleos();
      // the player is as good as the AI can be
      const player = new AISystem(m.game(), m.p1().id, { minMoveDuration: 0 });
      player.initialize();
      void player.act();
      await waitUntil('the end of the match', () => isGameOver(m), 50_000);
      player.shutdown();
      if (process.env.SIM_LOG) {
        console.log(
          `match ${matches}: ${m.p1().victoryPoints}-${m.p2().victoryPoints}, Kaleos plays on turns ${plays.join()}`
        );
      }
      // he plays cards all along
      expect(new Set(plays).size).toBeGreaterThanOrEqual(3);
      hasWon = m.game().gamePhaseSystem.winners.map(w => w.id).join() === 'p1';
      if (!hasWon) {
        await waitUntil('the defeat', () => m.tutorial.status === 'failed');
        await m.tutorial.retry();
        await m.waitForP1Action();
      }
    }
    expect(hasWon).toBe(true);
    expect(oddities).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 90_000);
});
