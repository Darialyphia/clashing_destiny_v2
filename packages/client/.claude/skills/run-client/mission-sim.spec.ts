// Runs tutorial missions in the engine only, without a browser: seconds instead of minutes.
// It has to live in packages/engine/__test__/ to run (vitest only includes that folder), see SKILL.md.
import { describe, expect, it, vi } from 'vitest';
import {
  TutorialV2,
  type TutorialReplayCheckResult
} from '../src/tutorial/v2/tutorial';
import { missions } from '../../client/src/pages/missions/index';
import { GAME_PHASES, INTERACTION_STATES } from '../src/game/game.enums';
import { CARD_LOCATIONS } from '../src/card/card.enums';
import type { SerializedInput } from '../src/input/input-system';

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

// the player's inputs, dispatched through the step's validation. Moves go to the left battlefield
const playerActions = (m: Mission) => {
  const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
  const p1Id = () => m.p1().id;
  const onBoard = (player: Player, blueprintId: string) =>
    player.minions.find(minion => minion.blueprintId === blueprintId)!;
  const emptyLeftIndex = () =>
    m.p1().boardSide.leftBattlefield.spaces.find(space => space.isEmpty)!.index;
  const emptyBaseId = () =>
    m.p1().boardSide.base.find(space => space.isEmpty)!.id;
  return {
    onBoard,
    influence: () => [
      m.p1().boardSide.leftBattlefield.commandmentScore,
      m.p2().boardSide.leftBattlefield.commandmentScore
    ],
    vp: () => [m.p1().victoryPoints, m.p2().victoryPoints],
    move: (cardId: string) =>
      m.act({
        type: 'move',
        payload: {
          playerId: p1Id(),
          cardId,
          zone: LEFT,
          index: emptyLeftIndex()
        }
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

// Steel and Shadow: the nth copy of a card, wherever it is, counting from 0 in the order the copies were created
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

// plays Steel and Shadow's guided turns, up to the puzzle
const playSteelAndShadowToPuzzle = async (m: Mission) => {
  const { retreat, score, pass, attack, play, playSpell, influence, vp } =
    playerActions(m);
  const adept = () => nthCard(m.p1(), 'tutorial-windblade-adept');
  const knight = () => nthCard(m.p1(), 'tutorial-silverguard-knight');
  const sentry = () => nthCard(m.p2(), 'tutorial-xaan-sentry');

  // turn 1: a ready Adept faces a ready Sentry. 0: attack it, both drop to 1 health
  await m.waitForP1Turn();
  await attack(adept().id, sentry().id);
  await m.waitForStep(1);
  expect([adept().remainingHp, sentry().remainingHp]).toEqual([1, 1]);
  // 1: the Sentry scores while the Adept is exhausted, pass
  await m.enterBox(1);
  await m.enterBox(2);
  await m.waitForP1Turn();
  expect(influence()).toEqual([0, 1]);
  await m.enterBox(3);
  await pass();

  // 2, turn 2, Kaleos acts first: he won turn 1, a Knight arrives, Kaleos plays an Executioner. Score with the Knight
  await m.waitForStep(2);
  await waitUntil('turn 2', () => m.game().turnSystem.elapsedTurns === 1);
  expect(vp()).toEqual([0, 1]);
  expect(adept().remainingHp).toBe(1);
  await m.waitForP1Turn();
  expect(m.p2().minionsInBase.map(c => c.blueprintId)).toEqual([
    'tutorial-executioner'
  ]);
  await score(knight().id);
  // 3: the Executioner moves in. The exhausted Knight can't move, the Adept retreats to the Base
  await m.waitForStep(3);
  await m.waitForP1Turn();
  expect(m.p2().minionsInLeftBattlefield).toHaveLength(2);
  expect(knight().canMoveManually).toBe(false);
  await retreat(adept().id);
  // 4: the Executioner kills the exhausted Knight, whose influence stays. True Strike kills the Executioner
  await m.waitForStep(4);
  await m.waitForP1Turn();
  expect(knight().isOnBoard).toBe(false);
  expect(influence()).toEqual([3, 0]);
  const executioner = nthCard(m.p2(), 'tutorial-executioner');
  await playSpell(nthCard(m.p1(), 'tutorial-true-strike').id, executioner.id);
  // 5: the Sentry scores, pass: the player wins turn 2
  await m.waitForStep(5);
  expect(executioner.isOnBoard).toBe(false);
  await m.waitForP1Turn();
  expect(influence()).toEqual([3, 1]);
  await pass();

  // 6, turn 3, the player acts first: Kaleos's reserves arrive, the player reads the Templar.
  // Reading it is a hover, which completes the step: there is no DOM here, so complete it directly
  await m.waitForStep(6);
  await waitUntil('turn 3', () => m.game().turnSystem.elapsedTurns === 2);
  expect(vp()).toEqual([1, 1]);
  await m.waitForP1Turn();
  expect(
    m.dispatch({ type: 'pass', payload: { playerId: m.p1().id } })
  ).toMatchObject({ isValid: false });
  await m.tutorial.next();

  // 7: the Templar's On Enter finishes the Sentry
  await m.waitForStep(7);
  await play(m.findInHand('tutorial-sunstone-templar').id, sentry().id);
  expect(sentry().isOnBoard).toBe(false);

  // 8: the puzzle. The Keeper scores, a second Sentry, a second Adept and a True Strike arrive
  await m.waitForStep(8);
  await m.waitForP1Turn();
};

const steelAndShadowPuzzle = (m: Mission) => {
  const { move, score, attack, playSpell } = playerActions(m);
  const adeptA = () => nthCard(m.p1(), 'tutorial-windblade-adept');
  const adeptB = () => nthCard(m.p1(), 'tutorial-windblade-adept', 1);
  const templar = () => nthCard(m.p1(), 'tutorial-sunstone-templar');
  const trueStrike = () => nthCard(m.p1(), 'tutorial-true-strike', 1);
  const keeper = () => nthCard(m.p2(), 'tutorial-shrine-keeper');
  const executioner = () => nthCard(m.p2(), 'tutorial-executioner', 1);
  const sentry = () => nthCard(m.p2(), 'tutorial-xaan-sentry', 1);
  const lines: Record<string, Array<() => Promise<void>>> = {
    // the spell on the Executioner, the free kill, then both soldiers of the Base finish the Sentry
    careful: [
      () => playSpell(trueStrike().id, executioner().id),
      () => attack(adeptB().id, keeper().id),
      () => move(templar().id),
      () => attack(templar().id, sentry().id),
      () => move(adeptA().id),
      () => attack(adeptA().id, sentry().id)
    ],
    // scoring spends the Adept: the Sentry survives with 1 health
    scoring: [
      () => score(adeptB().id),
      () => playSpell(trueStrike().id, executioner().id),
      () => move(templar().id),
      () => attack(templar().id, keeper().id),
      () => move(adeptA().id),
      () => attack(adeptA().id, sentry().id)
    ],
    // the wounded Adept stays in the Base: the Sentry survives with 1 health
    forgetBase: [
      () => playSpell(trueStrike().id, executioner().id),
      () => attack(adeptB().id, sentry().id),
      () => move(templar().id),
      () => attack(templar().id, keeper().id)
    ],
    // the Adept trades itself for the Executioner: the puzzle is won, but with a single soldier left
    trade: [
      () => attack(adeptB().id, executioner().id),
      () => playSpell(trueStrike().id, keeper().id),
      () => move(templar().id),
      () => attack(templar().id, sentry().id),
      () => move(adeptA().id),
      () => attack(adeptA().id, sentry().id)
    ]
  };
  const isOver = () => m.step() !== 8 || m.tutorial.status === 'failed';
  return {
    trueStrike,
    play: async (line: keyof typeof lines) => {
      await playFreePlay(
        m,
        lines[line].map(run => ({ run })),
        isOver
      );
      await waitUntil('puzzle over', isOver);
    }
  };
};

// from the end of the puzzle to the start of the skirmish: pass, Kaleos's Keeper wins turn 3
const playSteelAndShadowToSkirmish = async (m: Mission) => {
  await m.waitForStep(9);
  await m.waitForP1Turn();
  await playerActions(m).pass();
  await m.waitForStep(10);
  await waitUntil('turn 4', () => m.game().turnSystem.elapsedTurns === 3);
};

/**
 * The player's skirmish habits. A strategy picks the next input, or null to pass.
 * careless scores as soon as it can. careful kills what can't strike back (exhausted or without attack) when it can,
 * and only scores once no ready Executioner can punish it.
 */
const steelAndShadowSkirmish = (m: Mission) => {
  const { move, score, attack, play } = playerActions(m);
  type Strategy = () => (() => Promise<void>) | null;
  const enemies = () => m.p2().minionsInLeftBattlefield as any[];
  const ready = (list: any[]) => list.filter(c => !c.isExhausted);
  const playOrMove = () => {
    const minion = m.p1().cardManager.hand.find(c => c.kind === 'MINION');
    if (minion && m.p1().boardSide.base.some(space => space.isEmpty)) {
      return () => play(minion.id);
    }
    const inBase = (m.p1().minionsInBase as any[]).find(c => c.canMoveManually);
    const hasRoom = m
      .p1()
      .boardSide.leftBattlefield.spaces.some(space => space.isEmpty);
    if (inBase && hasRoom) return () => move(inBase.id);
    return null;
  };
  const strategies: Record<string, Strategy> = {
    careless: () => {
      const scorer = ready(m.p1().minionsInLeftBattlefield).find(
        c => c.canScore
      );
      if (scorer) return () => score(scorer.id);
      return playOrMove();
    },
    careful: () => {
      const attackers = ready(m.p1().minionsInLeftBattlefield).sort(
        (a, b) => a.commandment - b.commandment
      );
      // a kill that costs nothing: the target can't strike back
      for (const target of enemies().filter(
        e => e.isExhausted || e.atk === 0
      )) {
        const attacker = attackers.find(a => a.atk >= target.remainingHp);
        if (attacker) return () => attack(attacker.id, target.id);
      }
      const isHunting = m
        .p2()
        .minions.some(
          (c: any) => c.blueprintId === 'tutorial-executioner' && !c.isExhausted
        );
      const isKaleosDone =
        m.p2().minionsInBase.length === 0 &&
        m.p2().cardManager.hand.length === 0 &&
        ready(enemies()).every(e => e.blueprintId === 'tutorial-executioner');
      if (!isHunting || isKaleosDone) {
        const scorer = attackers.find(c => c.canScore);
        if (scorer) return () => score(scorer.id);
      }
      return playOrMove();
    }
  };
  return {
    play: async (strategy: keyof typeof strategies) => {
      const isOver = () => isGameOver(m) || m.tutorial.status === 'failed';
      while (!isOver()) {
        if (!(await waitForP1TurnOrGameOver(m)) || isOver()) break;
        const action = strategies[strategy]();
        if (action) {
          await action();
        } else {
          await playerActions(m).pass();
        }
      }
      return {
        status: m.tutorial.status,
        winners: m.game().gamePhaseSystem.winners.map(p => p.id),
        board: describeBoard(m)
      };
    }
  };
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

/**
 * Plays any card from player 1's hand: a minion to the first empty space of the Base, a spell straight away,
 * then picks a target if the game asks for one (the first of `targets` it accepts, else the first it offers).
 */
const playAnyCard = async (
  m: Mission,
  cardId: string,
  targets: string[] = []
) => {
  const p1Id = m.p1().id;
  await m.act({
    type: 'declarePlayCard',
    payload: { playerId: p1Id, id: cardId }
  });
  if (
    m.game().interaction.getState() ===
    INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
  ) {
    const space = m.p1().boardSide.base.find(space => space.isEmpty)!;
    await m.act({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1Id, id: space.id }
    });
  }
  // an On Enter target is asked once the minion has entered
  await waitUntil(
    'the card to resolve or ask for a target',
    () =>
      m.game().interaction.getState() ===
        INTERACTION_STATES.SELECTING_CARDS_ON_BOARD ||
      (m.game().interaction.getState() === INTERACTION_STATES.IDLE &&
        m.game().gamePhaseSystem.getState() === GAME_PHASES.MAIN)
  );
  if (
    m.game().interaction.getState() ===
    INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
  ) {
    const { elligibleCards } = m
      .game()
      .interaction.getContext<'selecting_cards_on_board'>()
      .ctx.serialize();
    const target =
      targets.find(id => elligibleCards.includes(id)) ?? elligibleCards[0];
    await m.act({
      type: 'selectCardOnBoard',
      payload: { playerId: p1Id, cardId: target }
    });
  }
};

// plays Supply Lines' guided turns, up to the skirmish. turn2Plays: what the player spends the end of turn 2 on
const playSupplyLinesToSkirmish = async (
  m: Mission,
  turn2Plays: string[] = [
    'tutorial-silverguard-knight',
    'tutorial-sunstone-templar'
  ]
) => {
  const { score, pass, play, playSpell, influence, vp } = playerActions(m);
  const startingInitiate = () =>
    m
      .p2()
      .minionsInLeftBattlefield.find(
        c => c.blueprintId === 'tutorial-xaan-initiate'
      ) as any;
  const startingKnight = () =>
    m
      .p1()
      .minionsInLeftBattlefield.find(
        c => c.blueprintId === 'tutorial-silverguard-knight'
      ) as any;

  // turn 1: 5 cards in hand, the Off-faction Deserter gives 1 less Supply: 9 mana. 0: play the Adept
  await m.waitForP1Turn();
  expect(m.p1().cardManager.hand.map(c => c.blueprintId)).toEqual([
    'tutorial-windblade-adept',
    'tutorial-xaan-deserter',
    'tutorial-true-strike',
    'tutorial-sunstone-templar',
    'tutorial-sunforge-ballista'
  ]);
  expect(nthCard(m.p1(), 'tutorial-xaan-deserter').manaSupply).toBe(1);
  expect(m.p1().mana).toBe(9);
  expect(
    m.dispatch({ type: 'pass', payload: { playerId: m.p1().id } })
  ).toMatchObject({ isValid: false });
  await play(nthCard(m.p1(), 'tutorial-windblade-adept').id);
  // 1: mana is a snapshot: 6 left, though the Adept's Supply left the hand. The Initiate scores, play the Deserter
  await m.waitForStep(1);
  expect(m.p1().mana).toBe(6);
  await m.waitForP1Turn();
  expect(influence()).toEqual([0, 2]);
  await play(nthCard(m.p1(), 'tutorial-xaan-deserter').id);
  // 2: Kaleos plays a Warden, True Strike kills the exhausted Initiate
  await m.waitForStep(2);
  expect(m.p1().mana).toBe(4);
  await m.waitForP1Turn();
  expect(m.p2().minionsInBase.map(c => c.blueprintId)).toEqual([
    'tutorial-kaleos-warden'
  ]);
  await playSpell(
    nthCard(m.p1(), 'tutorial-true-strike').id,
    startingInitiate().id
  );
  // 3: the Warden moves in, the Knight scores
  await m.waitForStep(3);
  await m.waitForP1Turn();
  await score(startingKnight().id);
  // 4: Kaleos passes, pass with 2 mana left
  await m.waitForStep(4);
  await m.waitForP1Turn();
  expect(m.p1().mana).toBe(2);
  expect(influence()).toEqual([3, 2]);
  await pass();

  // 5, turn 2 starts with the per-turn replace: only the Ballista is accepted
  await m.waitForStep(5);
  await m.waitForP1Action();
  expect(vp()).toEqual([1, 0]);
  expect(
    m.dispatch({
      type: 'chooseCards',
      payload: { playerId: m.p1().id, indices: [] }
    })
  ).toMatchObject({ isValid: false });
  await replaceCards(m, ['tutorial-sunforge-ballista']);
  // 6: drawn back up to 5, 10 mana, the 2 left over are lost. Kaleos's Warden scores, play the Quartermaster
  await m.waitForStep(6);
  await m.waitForP1Turn();
  expect(m.p1().cardManager.hand.map(c => c.blueprintId)).toEqual([
    'tutorial-sunstone-templar',
    'tutorial-quartermaster',
    'tutorial-sunforge-colossus',
    'tutorial-silverguard-knight',
    'tutorial-windblade-adept'
  ]);
  expect(m.p1().mana).toBe(10);
  expect(nthCard(m.p1(), 'tutorial-sunforge-ballista').location).toBe(
    'mainDeck'
  );
  await play(nthCard(m.p1(), 'tutorial-quartermaster').id);
  // 7: a card is Reserved. Kaleos plays a Keeper, then passes: spend the rest of the mana, pass
  await m.waitForStep(7);
  await m.waitForP1Turn();
  expect(m.p1().cardManager.reserve.size).toBe(1);
  expect(
    m.dispatch({
      type: 'score',
      payload: { playerId: m.p1().id, minionId: startingKnight().id }
    })
  ).toMatchObject({ isValid: false });
  for (const blueprintId of turn2Plays) {
    await m.waitForP1Turn();
    await playAnyCard(m, m.findInHand(blueprintId).id);
  }
  await m.waitForP1Turn();
  await pass();

  // 8, turn 3: the skirmish starts with the per-turn replace
  await m.waitForStep(8);
  await m.waitForP1Action();
  expect(vp()).toEqual([1, 1]);
};

/**
 * The player's Supply Lines skirmish habits. A strategy picks the next input, or null to pass.
 * careless replaces the Colossus (it looks as unaffordable as the Ballista was), plays its cheapest cards first
 * and scores as soon as it can. careful keeps the Colossus and plays it first, fells a Warden with it, kills what
 * can't strike back, and only scores with minions a Warden can't kill.
 */
const supplyLinesSkirmish = (m: Mission) => {
  const { move, score, attack } = playerActions(m);
  type Strategy = {
    replace: string[];
    next: () => (() => Promise<void>) | null;
  };
  const enemies = () => m.p2().minionsInLeftBattlefield as any[];
  const mine = () => m.p1().minionsInLeftBattlefield as any[];
  const ready = (list: any[]) => list.filter(c => !c.isExhausted);
  const hasBattlefieldRoom = () =>
    m.p1().boardSide.leftBattlefield.spaces.some(space => space.isEmpty);
  const hasBaseRoom = () => m.p1().boardSide.base.some(space => space.isEmpty);
  const affordable = () =>
    (m.p1().cardManager.hand as any[]).filter(
      c =>
        c.manaCost <= m.p1().mana &&
        (c.kind !== 'SPELL' || enemies().length > 0) &&
        (c.kind !== 'MINION' || hasBaseRoom())
    );
  // spells and On Enter damage: the enemy that dies to it, the most influence first
  const spellTargets = () =>
    [...(m.p2().minions as any[])]
      .sort((a, b) => b.commandment - a.commandment)
      .map(c => c.id);
  const playCard = (c: any) => () => playAnyCard(m, c.id, spellTargets());
  const moveIn = (strongestFirst: boolean) => {
    const inBase = (m.p1().minionsInBase as any[])
      .filter(c => c.canMoveManually)
      .sort((a, b) => (strongestFirst ? b.commandment - a.commandment : 0));
    if (inBase[0] && hasBattlefieldRoom()) return () => move(inBase[0].id);
    return null;
  };
  // the Colossus first, a Keeper dies before it scores, the strongest minions hold the battlefield
  const carefulNext = ({ killsKeepers }: { killsKeepers: boolean }) => {
    const hand = affordable();
    const colossus = hand.find(
      c => c.blueprintId === 'tutorial-sunforge-colossus'
    );
    if (colossus) return playCard(colossus);
    const keeper = enemies().find(
      e => e.blueprintId === 'tutorial-shrine-keeper' && !e.isExhausted
    );
    if (keeper && killsKeepers) {
      // a minion worth less than the Keeper: the attack spends its score
      const attacker = ready(mine())
        .sort((a, b) => a.commandment - b.commandment)
        .find(
          a => a.atk >= keeper.remainingHp && a.commandment < keeper.commandment
        );
      if (attacker) return () => attack(attacker.id, keeper.id);
      const spell = hand.find(c => c.blueprintId === 'tutorial-true-strike');
      if (spell) return () => playAnyCard(m, spell.id, [keeper.id]);
    }
    const moving = moveIn(true);
    if (moving) return moving;
    const [scorer] = ready(mine())
      .filter(c => c.canScore)
      .sort((a, b) => b.commandment - a.commandment);
    if (scorer) return () => score(scorer.id);
    const [priciest] = hand.sort((a, b) => b.manaCost - a.manaCost);
    if (priciest) return playCard(priciest);
    return null;
  };
  const strategies: Record<string, Strategy> = {
    careless: {
      replace: ['tutorial-sunforge-colossus'],
      next: () => {
        const [cheapest] = affordable().sort((a, b) => a.manaCost - b.manaCost);
        // its spells hit whatever comes first
        if (cheapest) return () => playAnyCard(m, cheapest.id);
        const scorer = ready(mine()).find(c => c.canScore);
        if (scorer) return () => score(scorer.id);
        return moveIn(false);
      }
    },
    careful: {
      replace: [],
      next: () => carefulNext({ killsKeepers: true })
    },
    // careful, but the Colossus looks as unaffordable as the Ballista was
    carefulWithoutColossus: {
      replace: ['tutorial-sunforge-colossus'],
      next: () => carefulNext({ killsKeepers: true })
    },
    // carefulWithoutColossus, but lets the Keepers score
    ignoresKeepersWithoutColossus: {
      replace: ['tutorial-sunforge-colossus'],
      next: () => carefulNext({ killsKeepers: false })
    }
  };
  return {
    play: async (strategy: keyof typeof strategies) => {
      const { replace, next } = strategies[strategy];
      const isOver = () => isGameOver(m) || m.tutorial.status === 'failed';
      while (!isOver()) {
        await waitUntil(
          'player 1 to act, or the game to end',
          () => isOver() || m.canP1Act()
        );
        if (isOver()) break;
        if (
          m.game().interaction.getState() === INTERACTION_STATES.CHOOSING_CARDS
        ) {
          await replaceCards(m, replace);
          continue;
        }
        const action = next();
        if (action) {
          await action();
        } else {
          await playerActions(m).pass();
        }
      }
      return {
        status: m.tutorial.status,
        winners: m.game().gamePhaseSystem.winners.map(p => p.id),
        board: describeBoard(m)
      };
    }
  };
};

// The Final Clash: the opening replace, then the hover of the left Location, up to the light-guidance turn
const playFinalClashOpening = async (m: Mission) => {
  await replaceCards(m, ['tutorial-sunforge-ballista']);
  await m.waitForStep(1);
  await m.waitForP1Turn();
  // the hover is a client event: skip it like the player reading the Location
  await m.tutorial.next();
  await m.waitForStep(2);
};

// The Final Clash, turn 1: the Lion to the left battlefield, where Moonlit Pass gives it +1 influence, and it scores.
// Then it passes, and answers the replace of turn 2 by keeping every card
const playFinalClashFirstTurn = async (m: Mission) => {
  const lion = m.findInHand('tutorial-azurite-lion');
  await playAnyCard(m, lion.id);
  await m.waitForP1Turn();
  await m.act({
    type: 'move',
    payload: {
      playerId: m.p1().id,
      cardId: lion.id,
      zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
      index: 0
    }
  });
  await m.waitForP1Turn();
  await m.act({
    type: 'score',
    payload: { playerId: m.p1().id, minionId: lion.id }
  });
  await passUntil(m, () => m.canP1Act() && isChoosingCards(m));
  await replaceCards(m, []);
};

const isChoosingCards = (m: Mission) =>
  m.game().interaction.getState() === INTERACTION_STATES.CHOOSING_CARDS;

// player 1 passes whenever it has the initiative, until `until` holds. Unlike playFreePlay,
// it also stops while a card choice waits for player 1, like the replace that starts a turn
const passUntil = async (m: Mission, until: () => boolean) => {
  while (!until()) {
    await waitUntil(
      'player 1 to act, or the condition',
      () => until() || m.canP1Act()
    );
    if (until()) break;
    if (isChoosingCards(m)) throw new Error('A card choice waits for player 1');
    await m.act({ type: 'pass', payload: { playerId: m.p1().id } });
  }
};

// The Final Clash, turns 2 and 3: the Regalia played and used on the Lion, then Argeon from the Reserve,
// up to the free play of the rest of the match
const playFinalClashToMatch = async (m: Mission) => {
  await playFinalClashOpening(m);
  await playFinalClashFirstTurn(m);
  await m.waitForStep(3);
  await m.waitForP1Turn();
  const regalia = m.findInHand('tutorial-arclyte-regalia');
  await playAnyCard(m, regalia.id);
  await m.waitForStep(4);
  await m.waitForP1Turn();
  const lion = m
    .p1()
    .minions.find(c => c.blueprintId === 'tutorial-azurite-lion')!;
  m.dispatch({
    type: 'declareUseCardAbility',
    payload: {
      playerId: m.p1().id,
      cardId: regalia.id,
      abilityId: 'tutorial-arclyte-regalia-ability'
    }
  });
  await m.waitForState(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
  await m.act({
    type: 'selectCardOnBoard',
    payload: { playerId: m.p1().id, cardId: lion.id }
  });
  await m.waitForStep(5);
  await waitUntil(
    'Argeon in the Reserve',
    () => m.p1().cardManager.reserve.size === 1
  );
  // the empowered Lion takes the left, which Kaleos leaves alone
  await m.waitForP1Turn();
  await m.act({
    type: 'score',
    payload: { playerId: m.p1().id, minionId: lion.id }
  });
  await passUntil(m, () => m.canP1Act() && isChoosingCards(m));
  await replaceCards(m, []);
  await m.waitForStep(6);
  await m.waitForP1Turn();
  await playAnyCard(m, m.findInHand('tutorial-argeon-highmane').id);
  await m.waitForStep(7);
};

// one line per turn when SIM_LOG is set: Victory Points, then each minion as name@zone influence/attack/hp
const describeMatch = (m: Mission) => {
  const minions = (player: Player) =>
    (player.minions as any[])
      .map(
        c =>
          `${c.blueprintId.replace('tutorial-', '')}@${String(c.location)[0]}${c.commandment}/${c.atk}/${c.remainingHp}`
      )
      .join(' ');
  return `vp ${m.p1().victoryPoints}-${m.p2().victoryPoints} | ${minions(m.p1())} || ${minions(m.p2())}`;
};

/**
 * The Final Clash, the rest of the match against the tutorial AI, on both battlefields.
 * careless plays its cheapest cards first, sends everyone to the left battlefield and scores as soon as it can.
 * careful takes free kills (exhausted enemies), spends its removal on what it kills, gathers where it leads, and scores
 * with minions no ready enemy can kill first.
 */
const finalClashMatch = (m: Mission) => {
  const { score, attack } = playerActions(m);
  const ZONES = [
    CARD_LOCATIONS.LEFT_BATTLEFIELD,
    CARD_LOCATIONS.RIGHT_BATTLEFIELD
  ] as const;
  type Zone = (typeof ZONES)[number];
  const sideOf = (player: Player, zone: Zone) =>
    zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
      ? player.boardSide.leftBattlefield
      : player.boardSide.rightBattlefield;
  const minionsOn = (player: Player, zone: Zone) =>
    (player.minions as any[]).filter(c => c.location === zone);
  const ready = (list: any[]) => list.filter(c => !c.isExhausted);
  const hasBaseRoom = () => m.p1().boardSide.base.some(space => space.isEmpty);
  // Quartermaster's Reserve and Secrets ask for choices these players don't make
  const isPlayable = (c: any) =>
    c.manaCost <= m.p1().mana &&
    c.blueprintId !== 'tutorial-quartermaster' &&
    c.kind !== 'SECRET' &&
    (c.kind !== 'SPELL' || m.p2().minions.length > 0) &&
    (c.kind !== 'MINION' || hasBaseRoom());
  const affordable = () =>
    (m.p1().cardManager.hand as any[]).filter(isPlayable);
  const moveTo = (minion: any, zone: Zone) => () => {
    const space = sideOf(m.p1(), zone).spaces.find(space => space.isEmpty)!;
    return m.act({
      type: 'move',
      payload: {
        playerId: m.p1().id,
        cardId: minion.id,
        zone,
        index: space.index
      }
    });
  };
  const hasRoom = (zone: Zone) =>
    sideOf(m.p1(), zone).spaces.some(space => space.isEmpty);
  const canKill = (attacker: any, target: any) =>
    attacker.atk >= target.remainingHp;
  const survives = (attacker: any, target: any) =>
    target.isExhausted || target.atk < attacker.remainingHp;
  // a ready enemy on its battlefield that can kill it once it is exhausted
  const isThreatened = (minion: any) =>
    ready(minionsOn(m.p2(), minion.location)).some(
      enemy => enemy.atk >= minion.remainingHp
    );
  const influenceLead = (zone: Zone) =>
    sideOf(m.p1(), zone).commandmentScore -
    sideOf(m.p2(), zone).commandmentScore;

  const careless = () => {
    const [cheapest] = affordable().sort((a, b) => a.manaCost - b.manaCost);
    if (cheapest) return () => playAnyCard(m, cheapest.id);
    const scorer = (m.p1().minionsInBattlefield as any[]).find(
      c => !c.isExhausted && c.canScore
    );
    if (scorer) return () => score(scorer.id);
    const mover = (m.p1().minionsInBase as any[]).find(c => c.canMoveManually);
    if (mover && hasRoom(CARD_LOCATIONS.LEFT_BATTLEFIELD)) {
      return moveTo(mover, CARD_LOCATIONS.LEFT_BATTLEFIELD);
    }
    return null;
  };

  // spells and On Enter damage: what 2 damage kills, Executioners first, then the most influence
  const damageTargets = () =>
    [...(m.p2().minions as any[])]
      .sort(
        (a, b) =>
          Number(b.remainingHp <= 2) - Number(a.remainingHp <= 2) ||
          Number(b.blueprintId === 'tutorial-executioner') -
            Number(a.blueprintId === 'tutorial-executioner') ||
          b.commandment - a.commandment
      )
      .map(c => c.id);
  const careful = () => {
    const [priciest] = affordable()
      .filter(c => c.kind !== 'SPELL' || damageTargets().length > 0)
      .sort((a, b) => b.manaCost - a.manaCost);
    if (priciest) return () => playAnyCard(m, priciest.id, damageTargets());
    // free kills first: exhausted enemies don't strike back
    for (const freeOnly of [true, false]) {
      for (const zone of ZONES) {
        for (const minion of ready(minionsOn(m.p1(), zone))) {
          const target = minionsOn(m.p2(), zone)
            .filter(
              enemy =>
                (!freeOnly || enemy.isExhausted) &&
                canKill(minion, enemy) &&
                survives(minion, enemy) &&
                minion.potentialAttackTargets.some((t: any) => t.equals(enemy))
            )
            .sort((a, b) => b.commandment - a.commandment)[0];
          if (target) return () => attack(minion.id, target.id);
        }
      }
    }
    const scorers = (m.p1().minionsInBattlefield as any[]).filter(
      c => !c.isExhausted && c.canScore
    );
    const [safe] = scorers
      .filter(c => !isThreatened(c))
      .sort((a, b) => b.commandment - a.commandment);
    if (safe) return () => score(safe.id);
    // the army gathers where it leads, or loses by the least: one battlefield held beats two lost
    const mover = (m.p1().minionsInBase as any[]).find(c => c.canMoveManually);
    const destination = [...ZONES]
      .filter(hasRoom)
      .sort((a, b) => influenceLead(b) - influenceLead(a))[0];
    if (mover && destination) return moveTo(mover, destination);
    // a threatened minion still scores where its influence flips or holds the battlefield
    const [risky] = scorers
      .filter(c => influenceLead(c.location) <= 0)
      .sort((a, b) => b.commandment - a.commandment);
    if (risky) return () => score(risky.id);
    return null;
  };

  const strategies = { careless, careful };
  return {
    play: async (strategy: keyof typeof strategies) => {
      const nextAction = strategies[strategy];
      const isOver = () => isGameOver(m) || m.tutorial.status === 'failed';
      let lastTurn = -1;
      while (!isOver()) {
        await waitUntil(
          'player 1 to act, or the game to end',
          () => isOver() || m.canP1Act(),
          20_000
        );
        if (
          process.env.SIM_LOG &&
          m.game().turnSystem.elapsedTurns !== lastTurn
        ) {
          lastTurn = m.game().turnSystem.elapsedTurns;
          console.log(`[${strategy}] turn ${lastTurn + 1} ${describeMatch(m)}`);
        }
        if (isOver()) break;
        if (isChoosingCards(m)) {
          await replaceCards(m, []);
          continue;
        }
        const action = nextAction();
        if (action) {
          await action();
        } else {
          await playerActions(m).pass();
        }
      }
      return {
        status: m.tutorial.status,
        winners: m.game().gamePhaseSystem.winners.map(p => p.id),
        vp: [m.p1().victoryPoints, m.p2().victoryPoints],
        turn: m.game().turnSystem.elapsedTurns
      };
    }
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
    const { move, score, pass, attack, play, onBoard, influence, vp } =
      playerActions(m);
    const lieutenant = () => onBoard(m.p1(), 'tutorial-lieutenant');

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
    await m.waitForReplayChecks();
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);

    const playPuzzle = (actions: PuzzleAction[]) => playFreePlay(m, actions);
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

  it('steel-and-shadow (Steel and Shadow): plays the guided turns, a retried puzzle and a retried skirmish to a win', async () => {
    const m = await startMission('steel-and-shadow');
    await playSteelAndShadowToPuzzle(m);
    const puzzle = steelAndShadowPuzzle(m);
    const boardWithHand = () =>
      `${describeBoard(m)} | hand ${m.p1().cardManager.hand.map(c => c.id)}`;
    await waitUntil(
      'puzzle board',
      () => puzzle.trueStrike()?.location === 'hand'
    );
    const puzzleBoard = boardWithHand();
    expect(m.tutorial.objective).toBe('Destroy every enemy minion this turn');
    await m.waitForReplayChecks();

    // careless puzzles: an Adept scores, or the wounded Adept stays in the Base. The Sentry survives the turn
    for (const line of ['scoring', 'forgetBase'] as const) {
      await puzzle.play(line);
      expect(m.tutorial.status).toBe('failed');
      expect(m.p2().minions.map(c => c.blueprintId)).toEqual([
        'tutorial-xaan-sentry'
      ]);
      const checkCount = m.replayChecks.length;
      await m.tutorial.retry();
      await waitUntil(
        'puzzle board after retry',
        () => boardWithHand() === puzzleBoard
      );
      await m.waitForP1Turn();
      expect(m.tutorial.objective).toContain('bring back the Adept');
      await waitUntil(
        'replay check after retry',
        () => m.replayChecks.length === checkCount + 1
      );
    }
    // careful: every enemy falls, and Kaleos's Keeper still wins turn 3
    await puzzle.play('careful');
    expect(m.step()).toBe(9);
    await playSteelAndShadowToSkirmish(m);
    expect(playerActions(m).vp()).toEqual([1, 2]);
    expect(m.tutorial.objective).toBe('Win 2 more Victory Points');

    // careless skirmish: scoring right away lets both Keepers score
    const skirmish = steelAndShadowSkirmish(m);
    // without the instance ids: the setup scripts can be handled in another order after a retry, which numbers the
    // added cards differently
    const boardWithoutIds = () =>
      boardWithHand().replace(/-\d+(?=[@,]|$)/g, '');
    const skirmishBoard = boardWithoutIds();
    expect((await skirmish.play('careless')).status).toBe('failed');
    const checkCount = m.replayChecks.length;
    await m.tutorial.retry();
    await waitUntil(
      'skirmish board after retry',
      () => boardWithoutIds() === skirmishBoard
    );
    expect(m.tutorial.objective).toContain('Shrine Keepers');
    await waitUntil(
      'replay check after retry',
      () => m.replayChecks.length === checkCount + 1
    );
    // careful: kill the Keepers as they arrive, score once the Executioner can't punish it
    const result = await skirmish.play('careful');
    expect(result.winners).toEqual(['p1']);
    expect(playerActions(m).vp()).toEqual([3, 2]);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 180_000);

  it('steel-and-shadow: the skirmish can still be won with the fewest survivors of the puzzle', async () => {
    const m = await startMission('steel-and-shadow');
    await playSteelAndShadowToPuzzle(m);
    // the Adept trades itself for the Executioner, and the Sentry kills the exhausted Templar
    await steelAndShadowPuzzle(m).play('trade');
    expect(m.step()).toBe(9);
    expect(m.p1().minions).toHaveLength(1);
    await playSteelAndShadowToSkirmish(m);
    const skirmish = steelAndShadowSkirmish(m);
    expect((await skirmish.play('careful')).winners).toEqual(['p1']);
    expect(m.errors).toEqual([]);
  }, 120_000);
  it('supply-lines (Supply Lines): plays the guided turns, a retried skirmish and wins it with the Colossus', async () => {
    const m = await startMission('supply-lines');
    await playSupplyLinesToSkirmish(m);
    const boardWithHand = () =>
      `${describeBoard(m)} | hand ${m.p1().cardManager.hand.map(c => c.id)} | reserve ${m.p1().cardManager.reserve.size}`;
    // the skirmish starts with the replace of turn 3: the Reserved card is not in the hand yet
    const skirmishBoard = boardWithHand();
    expect(m.tutorial.objective).toBe('Win 2 more Victory Points');
    await m.waitForReplayChecks();
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);

    // careless: replaces the Colossus, spends on its cheapest cards, scores right away. Kaleos's Keeper wins him turns
    const skirmish = supplyLinesSkirmish(m);
    const careless = await skirmish.play('careless');
    expect(careless.status).toBe('failed');
    expect(careless.winners).toEqual(['p2']);

    await m.tutorial.retry();
    await waitUntil(
      'skirmish board after retry',
      () => boardWithHand() === skirmishBoard
    );
    expect(m.tutorial.objective).toContain('The Colossus needs 12 mana');
    await waitUntil(
      'replay check after retry',
      () => m.replayChecks.length === 10
    );

    // careful: the Colossus on turn 3, with the 6 cards the Reserve gives
    const result = await skirmish.play('careful');
    expect(result.winners).toEqual(['p1']);
    expect(playerActions(m).vp()).toEqual([3, 1]);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 180_000);

  it('supply-lines: without the Colossus, the skirmish is only won by killing the Keepers before they score', async () => {
    const m = await startMission('supply-lines');
    // the end of turn 2 spent differently: the guided turns don't depend on it
    await playSupplyLinesToSkirmish(m, ['tutorial-windblade-adept']);
    const skirmish = supplyLinesSkirmish(m);
    expect((await skirmish.play('ignoresKeepersWithoutColossus')).status).toBe(
      'failed'
    );
    await m.tutorial.retry();
    await m.waitForP1Action();
    expect((await skirmish.play('carefulWithoutColossus')).winners).toEqual([
      'p1'
    ]);
    expect(m.errors).toEqual([]);
  }, 180_000);

  it('final-clash (The Final Clash): the opening replace sends the Ballista back, under live rules with rotating Locations', async () => {
    const m = await startMission('final-clash');
    expect(m.game().config.VICTORY_POINTS_TO_WIN).toBe(7);
    expect(m.game().config.MAX_TURNS).toBe(8);
    expect(m.p1().minions).toHaveLength(0);
    await m.waitForP1Action();
    // keeping the Ballista is refused: the opening replace is the lesson
    expect(
      m.dispatch({
        type: 'chooseCards',
        payload: { playerId: m.p1().id, indices: [] }
      }).isValid
    ).toBe(false);
    await playFinalClashOpening(m);
    const hand = m.p1().cardManager.hand.map(c => c.blueprintId);
    expect(hand).toHaveLength(5);
    expect(hand).not.toContain('tutorial-sunforge-ballista');
    expect(m.p1().boardSide.leftBattlefield.locationCard?.blueprintId).toBe(
      'tutorial-moonlit-pass'
    );
    expect(m.p1().mana).toBe(10);
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('final-clash: turn 1 is retried until a battlefield is won', async () => {
    const m = await startMission('final-clash');
    await playFinalClashOpening(m);
    expect(m.tutorial.objective).toBe('Win at least one battlefield this turn');
    const turnStartBoard = describeBoard(m);

    // careless: passes right away, Kaleos's scores win him the right
    await passUntil(m, () => m.tutorial.status === 'failed');
    await m.tutorial.retry();
    await waitUntil(
      'turn 1 board after retry',
      () => describeBoard(m) === turnStartBoard
    );
    expect(m.tutorial.objective).toContain('Hint');

    await playFinalClashFirstTurn(m);
    await m.waitForStep(3);
    expect(m.p1().victoryPoints).toBeGreaterThanOrEqual(1);
    // the Locations rotated: Moonlit Pass slid right, Kaleos's Mistveil Marsh came in on the left
    expect(m.p1().boardSide.rightBattlefield.locationCard?.blueprintId).toBe(
      'tutorial-moonlit-pass'
    );
    expect(m.p2().boardSide.leftBattlefield.locationCard?.blueprintId).toBe(
      'tutorial-mistveil-marsh'
    );
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('final-clash: turns 2 and 3 teach the Regalia and bring Argeon and Kaleos onto the field', async () => {
    const m = await startMission('final-clash');
    await playFinalClashToMatch(m);
    const lion = m
      .p1()
      .minions.find(c => c.blueprintId === 'tutorial-azurite-lion')!;
    // +1 from Argeon's rally: the Regalia only lasted turn 2
    expect(lion.commandment).toBeGreaterThanOrEqual(3);
    await waitUntil('Kaleos Xaan on the field', () =>
      m.p2().minions.some(c => c.blueprintId === 'tutorial-kaleos-xaan')
    );
    expect(m.tutorial.objective).toBe(
      'Reach 7 Victory Points, or lead when turn 8 ends'
    );
    await m.waitForReplayChecks();
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 60_000);

  it('final-clash: a careless player loses the match, the retry restores it, and a careful one wins it', async () => {
    const m = await startMission('final-clash');
    await playFinalClashToMatch(m);
    const matchBoard = describeBoard(m);
    const match = finalClashMatch(m);

    // careless keeps up with Kaleos on one battlefield, but never wins the other: at best a draw, which fails the mission
    const careless = await match.play('careless');
    expect(careless.status).toBe('failed');
    expect(careless.winners).toContain('p2');

    await m.tutorial.retry();
    await waitUntil(
      'match board after retry',
      () => describeBoard(m) === matchBoard
    );
    expect(m.tutorial.objective).toContain('Hint');

    const careful = await match.play('careful');
    expect(careful.winners).toEqual(['p1']);
    expect(m.replayChecks.filter(check => !check.matches)).toEqual([]);
    expect(m.errors).toEqual([]);
  }, 400_000);
});
