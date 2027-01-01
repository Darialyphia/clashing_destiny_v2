import type { Nullable } from '@game/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameClient } from '../../src/client/client';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import type { GameOptions } from '../../src/game/game';
import {
  TutorialV2,
  type TutorialContext,
  type TutorialReplayCheckResult,
  type TutorialStep
} from '../../src/tutorial/v2/tutorial';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { testLocation } from '../helpers/test-session';

const minion = makeTestMinion({ id: 'test-tutorial-minion', manaSupply: 1 });
const gift = makeTestMinion({ id: 'test-tutorial-gift', manaSupply: 1 });

const deck = () => [...deckOf(minion.id, 10), ...deckOf(testLocation.id, 4)];

const gameOptions: GameOptions = {
  id: 'tutorial',
  rngSeed: 'tutorial-seed',
  history: [],
  overrides: {
    cardPool: {
      ...CARDS_DICTIONARY,
      [minion.id]: minion,
      [gift.id]: gift,
      [testLocation.id]: testLocation
    },
    config: {
      INITIAL_HAND_SIZE: 0,
      SHUFFLE_DECK_ON_GAME_START: false,
      START_OF_GAME_MULLIGANED_CARDS: 0,
      SHOULD_PAY_MANA: false
    }
  },
  players: [
    { id: 'p1', name: 'Player 1', deck: { cards: deck() } },
    { id: 'p2', name: 'Player 2', deck: { cards: deck() } }
  ]
};

const makeStep = (id: number, overrides: Partial<TutorialStep> = {}): TutorialStep => ({
  id,
  meta: {},
  setup() {},
  teardown() {},
  textBoxes: [],
  validateInput: () => ({ isValid: true }),
  solveCondition: () => false,
  failedCondition: () => false,
  canRetry: () => true,
  ...overrides
});

const p1BaseSpace = (ctx: TutorialContext, index: number) =>
  ctx.game.playerSystem.player1.boardSide.base[index];

describe('TutorialV2', () => {
  const tutorials: TutorialV2[] = [];

  afterEach(() => {
    for (const tutorial of tutorials.splice(0)) tutorial.ctx.game.shutdown();
  });

  const startTutorial = async (steps: TutorialStep[]) => {
    const tutorial = new TutorialV2({ gameOptions, steps, meta: {} });
    tutorials.push(tutorial);
    await tutorial.initialize({} as GameClient);
    await tutorial.start();
    return tutorial;
  };

  it('ctx.script runs a script through a recorded runScript input', async () => {
    const tutorial = await startTutorial([
      makeStep(0, {
        async setup(ctx) {
          await ctx.script('summonMinion', {
            playerId: 'p1',
            blueprintId: minion.id,
            spaceId: p1BaseSpace(ctx, 0).id,
            exhausted: false
          });
        }
      })
    ]);
    const { game } = tutorial.ctx;

    expect(game.playerSystem.player1.boardSide.base[0].card?.blueprintId).toBe(minion.id);
    expect(game.inputSystem.serialize().map(input => input.type)).toEqual(['runScript']);
  });

  it("ctx.opponent dispatches player 2's inputs, without the step's validation", async () => {
    const tutorial = await startTutorial([
      makeStep(0, {
        validateInput: input =>
          input.payload.playerId === 'p2'
            ? { isValid: false, reason: 'Only player 1 can act' }
            : { isValid: true },
        async setup(ctx) {
          await ctx.script('summonMinion', {
            playerId: 'p2',
            blueprintId: minion.id,
            spaceId: ctx.game.playerSystem.player2.boardSide.base[0].id,
            exhausted: false
          });
        }
      })
    ]);
    const { game } = tutorial.ctx;
    const enemy = game.playerSystem.player2.boardSide.base[0].card!;
    if (!game.turnSystem.initiativePlayer.equals(game.playerSystem.player2)) {
      tutorial.dispatch({ type: 'pass', payload: { playerId: 'p1' } });
      await vi.waitFor(() => expect(game.turnSystem.initiativePlayer.id).toBe('p2'));
    }
    const move = {
      type: 'move',
      payload: {
        playerId: 'p2',
        cardId: enemy.id,
        zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
        index: 0
      }
    } as const;

    expect(tutorial.dispatch(move)).toEqual({
      isValid: false,
      reason: 'Only player 1 can act'
    });
    await tutorial.ctx.opponent.move(enemy.id, CARD_LOCATIONS.LEFT_BATTLEFIELD, 0);

    expect(enemy.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);
    expect(game.inputSystem.serialize().at(-1)).toEqual(move);
  });

  it("doesn't check the step's conditions after a script, which only sets the step up", async () => {
    const solveCondition = vi.fn(() => true);
    const tutorial = await startTutorial([
      makeStep(0, {
        async setup(ctx) {
          await ctx.script('addCardToHand', { playerId: 'p1', blueprintId: gift.id });
        },
        solveCondition
      }),
      makeStep(1)
    ]);

    expect(solveCondition).not.toHaveBeenCalled();
    expect(tutorial.currentStep.id).toBe(0);
  });

  describe('objective', () => {
    it('a step shows, changes and hides it, and the client hears each change', async () => {
      const tutorial = await startTutorial([
        makeStep(0, {
          setup(ctx) {
            ctx.objective.show('Have more influence than Kaleos');
          }
        })
      ]);
      const changes: Array<Nullable<string>> = [];
      tutorial.onObjectiveChange(objective => changes.push(objective));

      expect(tutorial.objective).toBe('Have more influence than Kaleos');
      tutorial.ctx.objective.update('Score with your minion');
      expect(tutorial.objective).toBe('Score with your minion');
      tutorial.ctx.objective.hide();
      expect(tutorial.objective).toBeNull();
      expect(changes).toEqual(['Score with your minion', null]);
    });

    it('a retry restores the objective the step started with', async () => {
      const tutorial = await startTutorial([
        makeStep(0, {
          setup(ctx) {
            ctx.objective.show('Win the turn');
          }
        }),
        makeStep(1)
      ]);
      await tutorial.next();
      await vi.waitFor(() => expect(tutorial.currentStep.id).toBe(1));
      // something during the attempt, a text box for instance, hides it
      tutorial.ctx.objective.hide();
      const changes: Array<Nullable<string>> = [];
      tutorial.onObjectiveChange(objective => changes.push(objective));

      await tutorial.retry();

      expect(tutorial.objective).toBe('Win the turn');
      expect(changes).toEqual(['Win the turn']);
    });
  });

  describe('replay check', () => {
    const giveGift = {
      withScript: async (ctx: TutorialContext) => {
        await ctx.script('addCardToHand', { playerId: 'p1', blueprintId: gift.id });
      },
      directly: async (ctx: TutorialContext) => {
        const card = await ctx.game.playerSystem.player1.generateCard(gift.id, false);
        await card.addToHand();
      }
    };

    const runTwoSteps = async (
      setupFirstStep: (ctx: TutorialContext) => Promise<void>
    ) => {
      const results: TutorialReplayCheckResult[] = [];
      const tutorial = new TutorialV2({
        gameOptions,
        meta: {},
        replayCheck: { onResult: result => results.push(result), timeoutMs: 1000 },
        steps: [
          makeStep(0, {
            setup: setupFirstStep,
            solveCondition: ctx => ctx.game.turnSystem.initiativePlayer.id === 'p2'
          }),
          makeStep(1)
        ]
      });
      tutorials.push(tutorial);
      await tutorial.initialize({} as GameClient);
      await tutorial.start();
      tutorial.dispatch({ type: 'pass', payload: { playerId: 'p1' } });
      await vi.waitFor(
        () => expect(results.map(result => result.stepId)).toEqual([0, 1]),
        {
          timeout: 5000
        }
      );
      return results;
    };

    it('finds no mismatch when steps change the game through inputs', async () => {
      const results = await runTwoSteps(giveGift.withScript);

      expect(results.map(result => result.matches)).toEqual([true, true]);
    });

    it('reports a mismatch when a step changed the game without an input', async () => {
      const results = await runTwoSteps(giveGift.directly);

      expect(results[1].matches).toBe(false);
      expect(results[1].differences.join('\n')).toContain(`${gift.id}-`);
    });
  });

  describe('a step with a new game', () => {
    const summonAt = (index: number) => async (ctx: TutorialContext) => {
      await ctx.script('summonMinion', {
        playerId: 'p1',
        blueprintId: minion.id,
        spaceId: p1BaseSpace(ctx, index).id,
        exhausted: false
      });
      ctx.objective.show(`minion ${index}`);
    };
    const occupied = (tutorial: TutorialV2) =>
      tutorial.ctx.game.playerSystem.player1.boardSide.base.flatMap((space, index) =>
        space.card ? [index] : []
      );

    it('starts from an empty board, with its own rules and turns', async () => {
      const tutorial = await startTutorial([
        makeStep(0, { setup: summonAt(0) }),
        makeStep(1, {
          newGame: {
            overrides: {
              ...gameOptions.overrides,
              config: { ...gameOptions.overrides.config, VICTORY_POINTS_TO_WIN: 2 }
            }
          },
          setup: summonAt(1)
        }),
        makeStep(2, { newGame: {} })
      ]);
      const snapshots: unknown[] = [];
      tutorial.onNewGame(snapshot => {
        snapshots.push(snapshot);
      });
      const firstGame = tutorial.ctx.game;
      const victoryPointsToWin = firstGame.config.VICTORY_POINTS_TO_WIN;

      await tutorial.next();

      expect(tutorial.ctx.game).not.toBe(firstGame);
      expect(occupied(tutorial)).toEqual([1]);
      expect(tutorial.objective).toBe('minion 1');
      expect(tutorial.ctx.game.config.VICTORY_POINTS_TO_WIN).toBe(2);
      expect(snapshots).toHaveLength(1);

      // the changed rules are for that game only
      await tutorial.next();

      expect(occupied(tutorial)).toEqual([]);
      expect(tutorial.objective).toBeNull();
      expect(tutorial.ctx.game.config.VICTORY_POINTS_TO_WIN).toBe(victoryPointsToWin);
    });

    it('is started again by a retry, not the game before it', async () => {
      const tutorial = await startTutorial([
        makeStep(0, { setup: summonAt(0) }),
        makeStep(1, { newGame: {}, setup: summonAt(1) })
      ]);
      await tutorial.next();
      const game = tutorial.ctx.game;

      await tutorial.retry();

      expect(tutorial.ctx.game).not.toBe(game);
      expect(tutorial.currentStep.id).toBe(1);
      expect(occupied(tutorial)).toEqual([1]);
      expect(tutorial.objective).toBe('minion 1');
    });
  });

  it('a retry restores the board that earlier steps set up with scripts', async () => {
    const p1Minion = (ctx: TutorialContext) =>
      ctx.game.playerSystem.player1.minions.find(card => card.blueprintId === minion.id);
    const tutorial = await startTutorial([
      makeStep(0, {
        async setup(ctx) {
          await ctx.script('summonMinion', {
            playerId: 'p1',
            blueprintId: minion.id,
            spaceId: p1BaseSpace(ctx, 0).id,
            exhausted: false
          });
        },
        solveCondition: ctx => !!p1Minion(ctx)?.isOnBattlefield
      }),
      makeStep(1, {
        async setup(ctx) {
          await ctx.script('addCardToHand', { playerId: 'p1', blueprintId: gift.id });
        }
      })
    ]);
    const gifts = () =>
      tutorial.ctx.game.playerSystem.player1.cardManager.hand.filter(
        card => card.blueprintId === gift.id
      );
    expect(tutorial.ctx.game.turnSystem.initiativePlayer.id).toBe('p1');
    const minionId = p1Minion(tutorial.ctx)!.id;

    tutorial.dispatch({
      type: 'move',
      payload: {
        playerId: 'p1',
        cardId: minionId,
        zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
        index: 0
      }
    });
    await vi.waitFor(() => {
      expect(tutorial.currentStep.id).toBe(1);
      expect(gifts()).toHaveLength(1);
    });
    const giftId = gifts()[0].id;

    await tutorial.retry();

    await vi.waitFor(() => expect(gifts().map(card => card.id)).toEqual([giftId]));
    const restored = tutorial.ctx.game.cardSystem.getCardById(minionId);
    expect(restored?.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);
  });
});
