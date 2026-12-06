import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameClient } from '../../src/client/client';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import type { GameOptions } from '../../src/game/game';
import { GAME_PHASES } from '../../src/game/game.enums';
import {
  TutorialV2,
  type TutorialContext,
  type TutorialStep
} from '../../src/tutorial/v2/tutorial';
import {
  hasLostGame,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  hasVictoryPoints,
  hasWonGame,
  isCardDestroyed,
  startGoal
} from '../../src/tutorial/v2/tutorial-goals';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { testLocation } from '../helpers/test-session';

const minion = makeTestMinion({ id: 'test-goals-minion', manaSupply: 1, maxHp: 2 });

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const gameOptions = (config: GameOptions['overrides']['config'] = {}): GameOptions => ({
  id: 'tutorial-goals',
  rngSeed: 'tutorial-goals-seed',
  history: [],
  overrides: {
    cardPool: {
      ...CARDS_DICTIONARY,
      [testLocation.id]: testLocation,
      [minion.id]: minion
    },
    config: {
      INITIAL_HAND_SIZE: 0,
      SHUFFLE_DECK_ON_GAME_START: false,
      START_OF_GAME_MULLIGANED_CARDS: 0,
      CARDS_MULLIGANED_PER_TURN: 0,
      SHOULD_PAY_MANA: false,
      ...config
    }
  },
  players: [
    { id: 'p1', name: 'Player 1', deck: { cards: deckOf(testLocation.id, 4) } },
    { id: 'p2', name: 'Player 2', deck: { cards: deckOf(testLocation.id, 4) } }
  ]
});

const goalStep = (overrides: Partial<TutorialStep> = {}): TutorialStep => ({
  id: 0,
  meta: {},
  setup: startGoal,
  teardown() {},
  textBoxes: [],
  validateInput: () => ({ isValid: true }),
  solveCondition: () => false,
  failedCondition: () => false,
  canRetry: () => true,
  ...overrides
});

const setInfluence = (
  ctx: TutorialContext,
  playerId: string,
  zone: typeof LEFT | typeof RIGHT,
  amount: number
) => ctx.script('setInfluence', { playerId, zone, amount });

describe('tutorial goals', () => {
  const tutorials: TutorialV2[] = [];

  afterEach(() => {
    for (const tutorial of tutorials.splice(0)) tutorial.ctx.game.shutdown();
  });

  const startTutorial = async (
    step: Partial<TutorialStep> = {},
    config: GameOptions['overrides']['config'] = {}
  ) => {
    const tutorial = new TutorialV2({
      gameOptions: gameOptions(config),
      steps: [goalStep(step)],
      meta: {}
    });
    tutorials.push(tutorial);
    await tutorial.initialize({} as GameClient);
    await tutorial.start();
    return tutorial;
  };

  // both players pass, so the turn ends (and the game, if someone reached the VP to win)
  const endTurn = async (tutorial: TutorialV2) => {
    const { game } = tutorial.ctx;
    const turn = game.turnSystem.elapsedTurns;
    const isOver = () =>
      game.turnSystem.elapsedTurns > turn ||
      game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END;
    // a game that stops handling inputs must fail the test, not spin forever
    for (let passes = 0; !isOver(); passes++) {
      if (passes === 4) throw new Error('The turn did not end after both players passed');
      await game.dispatch({
        type: 'pass',
        payload: { playerId: game.turnSystem.initiativePlayer.id }
      });
    }
  };

  const summonEnemy = async (ctx: TutorialContext) => {
    const space = ctx.game.playerSystem.player2.boardSide.base[0];
    await ctx.script('summonMinion', {
      playerId: 'p2',
      blueprintId: minion.id,
      spaceId: space.id,
      exhausted: false
    });
    return space.card!.id;
  };

  describe('isCardDestroyed', () => {
    it('is true once the card is destroyed, not when it is only damaged', async () => {
      const tutorial = await startTutorial();
      const enemyId = await summonEnemy(tutorial.ctx);

      await tutorial.ctx.script('dealDamage', { cardId: enemyId, amount: 1 });
      expect(isCardDestroyed(tutorial.ctx, enemyId)).toBe(false);

      await tutorial.ctx.script('dealDamage', { cardId: enemyId, amount: 1 });
      expect(isCardDestroyed(tutorial.ctx, enemyId)).toBe(true);
    });
  });

  describe('hasVictoryPoints', () => {
    it('is true once the player has at least that many VP', async () => {
      const tutorial = await startTutorial();
      await tutorial.ctx.script('setVictoryPoints', { playerId: 'p2', amount: 3 });
      await tutorial.ctx.script('setVictoryPoints', { playerId: 'p1', amount: 2 });

      expect(hasVictoryPoints(tutorial.ctx, 3)).toBe(false);
      expect(hasVictoryPoints(tutorial.ctx, 2)).toBe(true);
    });
  });

  describe('hasWonGame and hasLostGame', () => {
    const startOneVpGame = async (p1Influence: number, p2Influence: number) => {
      const tutorial = await startTutorial({}, { VICTORY_POINTS_TO_WIN: 1 });
      await setInfluence(tutorial.ctx, 'p1', LEFT, p1Influence);
      await setInfluence(tutorial.ctx, 'p2', RIGHT, p2Influence);
      return tutorial;
    };

    it('are both false while the game goes on', async () => {
      const tutorial = await startOneVpGame(1, 0);

      expect(hasWonGame(tutorial.ctx)).toBe(false);
      expect(hasLostGame(tutorial.ctx)).toBe(false);
    });

    it('the player won', async () => {
      const tutorial = await startOneVpGame(1, 0);
      await endTurn(tutorial);

      expect(hasWonGame(tutorial.ctx)).toBe(true);
      expect(hasLostGame(tutorial.ctx)).toBe(false);
    });

    it('the opponent won', async () => {
      const tutorial = await startOneVpGame(0, 1);
      await endTurn(tutorial);

      expect(hasWonGame(tutorial.ctx)).toBe(false);
      expect(hasLostGame(tutorial.ctx)).toBe(true);
    });

    it('a draw is lost: the mission is not won', async () => {
      const tutorial = await startOneVpGame(1, 1);
      await endTurn(tutorial);

      expect(tutorial.ctx.game.gamePhaseSystem.winners).toHaveLength(2);
      expect(hasWonGame(tutorial.ctx)).toBe(false);
      expect(hasLostGame(tutorial.ctx)).toBe(true);
    });
  });

  describe('hasMoreInfluenceWhenTurnEnded', () => {
    it('reads the influence the battlefields had when the turn ended, not the reset one', async () => {
      const tutorial = await startTutorial();
      const { ctx } = tutorial;
      await setInfluence(ctx, 'p1', LEFT, 2);
      await setInfluence(ctx, 'p2', LEFT, 1);

      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, LEFT)).toBe(false);
      await endTurn(tutorial);

      expect(
        ctx.game.playerSystem.player1.boardSide.leftBattlefield.commandmentScore
      ).toBe(0);
      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, LEFT)).toBe(true);
      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, RIGHT)).toBe(false);
    });

    it("'both' needs more influence at both battlefields at the end of the same turn, 'any' at one", async () => {
      const tutorial = await startTutorial();
      await setInfluence(tutorial.ctx, 'p1', LEFT, 1);
      await endTurn(tutorial);
      await setInfluence(tutorial.ctx, 'p1', RIGHT, 1);
      await endTurn(tutorial);

      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, 'any')).toBe(true);
      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, 'both')).toBe(false);

      await setInfluence(tutorial.ctx, 'p1', LEFT, 1);
      await setInfluence(tutorial.ctx, 'p1', RIGHT, 1);
      await endTurn(tutorial);

      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, 'both')).toBe(true);
    });

    it('a tie is not more influence', async () => {
      const tutorial = await startTutorial();
      await setInfluence(tutorial.ctx, 'p1', LEFT, 2);
      await setInfluence(tutorial.ctx, 'p2', LEFT, 2);
      await endTurn(tutorial);

      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, LEFT)).toBe(false);
    });

    it('only counts turns that ended after the goal started', async () => {
      const tutorial = await startTutorial();
      await setInfluence(tutorial.ctx, 'p1', LEFT, 1);
      await endTurn(tutorial);

      startGoal(tutorial.ctx);

      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, LEFT)).toBe(false);
    });

    it('counts the turn that ends the game', async () => {
      const tutorial = await startTutorial({}, { VICTORY_POINTS_TO_WIN: 1 });
      await setInfluence(tutorial.ctx, 'p1', LEFT, 1);
      await endTurn(tutorial);

      expect(tutorial.ctx.game.gamePhaseSystem.getState()).toBe(GAME_PHASES.GAME_END);
      expect(hasMoreInfluenceWhenTurnEnded(tutorial.ctx, LEFT)).toBe(true);
    });
  });

  describe('hasRunOutOfTurns, as a failedCondition', () => {
    it('a one-turn goal fails when the turn ends', async () => {
      const tutorial = await startTutorial({
        failedCondition: ctx => hasRunOutOfTurns(ctx)
      });

      expect(hasRunOutOfTurns(tutorial.ctx)).toBe(false);
      await endTurn(tutorial);

      await vi.waitFor(() => expect(tutorial.status).toBe('failed'));
    });

    it('a skirmish fails once its turns have ended', async () => {
      const tutorial = await startTutorial({
        failedCondition: ctx => hasRunOutOfTurns(ctx, 2)
      });
      await endTurn(tutorial);
      expect(hasRunOutOfTurns(tutorial.ctx, 2)).toBe(false);
      expect(tutorial.status).toBe('in_progress');

      await endTurn(tutorial);

      await vi.waitFor(() => expect(tutorial.status).toBe('failed'));
    });

    it('fails when the game is lost before the turns run out', async () => {
      const tutorial = await startTutorial(
        { failedCondition: ctx => hasRunOutOfTurns(ctx, 3) },
        { VICTORY_POINTS_TO_WIN: 1 }
      );
      await setInfluence(tutorial.ctx, 'p2', LEFT, 1);
      await endTurn(tutorial);

      await vi.waitFor(() => expect(tutorial.status).toBe('failed'));
    });

    it("doesn't fail when the turn that ends the game wins it", async () => {
      const tutorial = await startTutorial(
        { failedCondition: ctx => hasRunOutOfTurns(ctx) },
        { VICTORY_POINTS_TO_WIN: 1 }
      );
      await setInfluence(tutorial.ctx, 'p1', LEFT, 1);
      await endTurn(tutorial);

      expect(hasWonGame(tutorial.ctx)).toBe(true);
      expect(hasRunOutOfTurns(tutorial.ctx)).toBe(false);
      expect(tutorial.status).toBe('in_progress');
    });

    it('a retry gives the turns back', async () => {
      const tutorial = await startTutorial({
        failedCondition: ctx => hasRunOutOfTurns(ctx)
      });
      await endTurn(tutorial);
      await vi.waitFor(() => expect(tutorial.status).toBe('failed'));

      await tutorial.retry();

      expect(tutorial.status).toBe('in_progress');
      expect(hasRunOutOfTurns(tutorial.ctx)).toBe(false);
      await endTurn(tutorial);
      await vi.waitFor(() => expect(tutorial.status).toBe('failed'));
    });
  });
});
