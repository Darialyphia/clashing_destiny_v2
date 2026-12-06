import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameClient } from '../../src/client/client';
import { CARD_KINDS, CARD_LOCATIONS, CARD_SETS } from '../../src/card/card.enums';
import { FACTION_IDS, type DeckFactionId } from '../../src/card/factions/factions';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import type { AnyCard } from '../../src/card/entities/card.entity';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import type { GameOptions } from '../../src/game/game';
import { TutorialV2, type TutorialContext } from '../../src/tutorial/v2/tutorial';
import {
  getTutorialAiInput,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  type TutorialAiOptions,
  type TutorialAiProfile
} from '../../src/tutorial/v2/tutorial-ai';
import type { BattlefieldZone } from '../../src/tutorial/v2/tutorial-goals';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { testLocation } from '../helpers/test-session';

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const minion = (
  id: string,
  stats: Partial<Pick<MinionBlueprint, 'atk' | 'maxHp' | 'commandment' | 'manaCost'>>
): MinionBlueprint => ({
  ...makeTestMinion({ id, manaSupply: 1 }),
  ...stats
});

// atk / hp / influence
const shrineKeeper = minion('test-ai-keeper', { atk: 1, maxHp: 1, commandment: 4 });
const executioner = minion('test-ai-executioner', {
  atk: 4,
  maxHp: 2,
  commandment: 2,
  manaCost: 3
});
const initiate = minion('test-ai-initiate', { atk: 1, maxHp: 2, commandment: 2 });
const adept = minion('test-ai-adept', { atk: 1, maxHp: 2, commandment: 1 });
const brute = minion('test-ai-brute', { atk: 3, maxHp: 4, commandment: 1 });
const wall = minion('test-ai-wall', { atk: 1, maxHp: 6, commandment: 1 });
const colossus = minion('test-ai-colossus', {
  atk: 8,
  maxHp: 8,
  commandment: 4,
  manaCost: 10
});

const gameOptions = (config: GameOptions['overrides']['config'] = {}): GameOptions => ({
  id: 'tutorial-ai',
  rngSeed: 'tutorial-ai-seed',
  history: [],
  overrides: {
    cardPool: {
      ...CARDS_DICTIONARY,
      [testLocation.id]: testLocation,
      ...Object.fromEntries(
        [shrineKeeper, executioner, initiate, adept, brute, wall, colossus].map(card => [
          card.id,
          card
        ])
      )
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

const tutorials: TutorialV2[] = [];

afterEach(() => {
  for (const tutorial of tutorials.splice(0)) tutorial.ctx.game.shutdown();
});

/**
 * A tutorial with a single step that never ends, and just enough of the client for the AI:
 * update notifications after each snapshot. Collects the game's errors.
 */
const startTutorialWith = async (options: GameOptions) => {
  const listeners = new Set<() => void>();
  const client = {
    onUpdateCompleted(callback: () => void) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    }
  };
  const tutorial = new TutorialV2({
    gameOptions: options,
    steps: [
      {
        id: 0,
        meta: {},
        setup() {},
        teardown() {},
        textBoxes: [],
        validateInput: () => ({ isValid: true }),
        solveCondition: () => false,
        failedCondition: () => false,
        canRetry: () => true
      }
    ],
    meta: {}
  });
  tutorials.push(tutorial);
  tutorial.onSnapshot(() => {
    setTimeout(() => {
      for (const listener of [...listeners]) listener();
    });
  });
  await tutorial.initialize(client as unknown as GameClient);
  const errors: unknown[] = [];
  tutorial.ctx.game.on(GAME_EVENTS.ERROR, async event => {
    errors.push(event.data.error);
  });
  await tutorial.start();
  return { ctx: tutorial.ctx, errors };
};

describe('tutorial AI', () => {
  const startTutorial = async (config: GameOptions['overrides']['config'] = {}) =>
    (await startTutorialWith(gameOptions(config))).ctx;

  const summon = async (
    ctx: TutorialContext,
    playerId: 'p1' | 'p2',
    blueprint: MinionBlueprint,
    zone: BattlefieldZone | typeof CARD_LOCATIONS.BASE,
    { index = 0, exhausted = false } = {}
  ) => {
    const { boardSide } = ctx.game.playerSystem.getPlayerById(playerId)!;
    const row =
      zone === LEFT
        ? boardSide.leftBattlefield.spaces
        : zone === RIGHT
          ? boardSide.rightBattlefield.spaces
          : boardSide.base;
    const space = row[index];
    await ctx.script('summonMinion', {
      playerId,
      blueprintId: blueprint.id,
      spaceId: space.id,
      exhausted
    });
    return space.card!.id;
  };

  // player 1 starts with the initiative
  const giveInitiativeToAi = (ctx: TutorialContext) =>
    ctx.game.dispatch({ type: 'pass', payload: { playerId: 'p1' } });

  const addToHand = async (ctx: TutorialContext, blueprint: { id: string }) => {
    await ctx.script('addCardToHand', { playerId: 'p2', blueprintId: blueprint.id });
    return ctx.game.playerSystem.player2.cardManager.hand.at(-1)!.id;
  };

  const decide = (ctx: TutorialContext, options: TutorialAiOptions = {}) =>
    getTutorialAiInput(ctx.game, options);

  describe('profiles', () => {
    it('a scorer always scores', async () => {
      const ctx = await startTutorial();
      const keeperId = await summon(ctx, 'p2', shrineKeeper, LEFT);
      await summon(ctx, 'p1', adept, LEFT, { exhausted: true });
      await giveInitiativeToAi(ctx);

      expect(
        decide(ctx, { profiles: { [shrineKeeper.id]: TUTORIAL_AI_PROFILES.scorer } })
      ).toEqual({ type: 'score', payload: { playerId: 'p2', minionId: keeperId } });
    });

    describe('a hunter', () => {
      const hunterOptions = {
        profiles: { [executioner.id]: TUTORIAL_AI_PROFILES.hunter }
      };

      it('attacks the exhausted minion it can kill', async () => {
        const ctx = await startTutorial();
        const executionerId = await summon(ctx, 'p2', executioner, LEFT);
        await summon(ctx, 'p1', adept, LEFT, { index: 0 });
        await summon(ctx, 'p1', wall, LEFT, { index: 1, exhausted: true });
        const preyId = await summon(ctx, 'p1', adept, LEFT, {
          index: 2,
          exhausted: true
        });
        await giveInitiativeToAi(ctx);

        expect(decide(ctx, hunterOptions)).toEqual({
          type: 'declareAttack',
          payload: { playerId: 'p2', attackerId: executionerId, targetId: preyId }
        });
      });

      it("otherwise attacks an exhausted minion it can't kill, rather than a ready one it can", async () => {
        const ctx = await startTutorial();
        const executionerId = await summon(ctx, 'p2', executioner, LEFT);
        await summon(ctx, 'p1', adept, LEFT, { index: 0 });
        const wallId = await summon(ctx, 'p1', wall, LEFT, { index: 1, exhausted: true });
        await giveInitiativeToAi(ctx);

        expect(decide(ctx, hunterOptions)).toEqual({
          type: 'declareAttack',
          payload: { playerId: 'p2', attackerId: executionerId, targetId: wallId }
        });
      });

      it('waits while no enemy is exhausted: the AI passes', async () => {
        const ctx = await startTutorial();
        await summon(ctx, 'p2', executioner, LEFT);
        await summon(ctx, 'p1', adept, LEFT);
        await giveInitiativeToAi(ctx);

        expect(decide(ctx, hunterOptions)).toEqual({
          type: 'pass',
          payload: { playerId: 'p2' }
        });
      });

      it('only hunts on its own battlefield', async () => {
        const ctx = await startTutorial();
        await summon(ctx, 'p2', executioner, LEFT);
        await summon(ctx, 'p1', adept, RIGHT, { exhausted: true });
        await giveInitiativeToAi(ctx);

        expect(decide(ctx, hunterOptions)).toEqual({
          type: 'pass',
          payload: { playerId: 'p2' }
        });
      });
    });

    describe('standard, the profile of minions without one', () => {
      it('attacks a minion it can kill and survive the strike back', async () => {
        const ctx = await startTutorial();
        const bruteId = await summon(ctx, 'p2', brute, LEFT);
        await summon(ctx, 'p1', executioner, LEFT, { index: 0 });
        const adeptId = await summon(ctx, 'p1', adept, LEFT, { index: 1 });
        await giveInitiativeToAi(ctx);

        expect(decide(ctx)).toEqual({
          type: 'declareAttack',
          payload: { playerId: 'p2', attackerId: bruteId, targetId: adeptId }
        });
      });

      it('otherwise scores', async () => {
        const ctx = await startTutorial();
        const bruteId = await summon(ctx, 'p2', brute, LEFT);
        await summon(ctx, 'p1', executioner, LEFT);
        await summon(ctx, 'p1', wall, LEFT, { index: 1, exhausted: true });
        await giveInitiativeToAi(ctx);

        expect(decide(ctx)).toEqual({
          type: 'score',
          payload: { playerId: 'p2', minionId: bruteId }
        });
      });
    });

    describe('a skirmisher', () => {
      const skirmisherOptions = {
        profiles: { [initiate.id]: TUTORIAL_AI_PROFILES.skirmisher }
      };

      it('scores when behind on its battlefield', async () => {
        const ctx = await startTutorial();
        const initiateId = await summon(ctx, 'p2', initiate, LEFT);
        await summon(ctx, 'p1', adept, LEFT, { exhausted: true });
        await ctx.script('setInfluence', { playerId: 'p1', zone: LEFT, amount: 1 });
        await giveInitiativeToAi(ctx);

        expect(decide(ctx, skirmisherOptions)).toEqual({
          type: 'score',
          payload: { playerId: 'p2', minionId: initiateId }
        });
      });

      it('otherwise attacks: a minion it can kill first, then an exhausted one', async () => {
        const ctx = await startTutorial();
        const initiateId = await summon(ctx, 'p2', initiate, LEFT);
        await summon(ctx, 'p1', wall, LEFT, { index: 0, exhausted: true });
        const woundedId = await summon(ctx, 'p1', adept, LEFT, { index: 1 });
        await ctx.script('dealDamage', { cardId: woundedId, amount: 1 });
        await giveInitiativeToAi(ctx);

        expect(decide(ctx, skirmisherOptions)).toEqual({
          type: 'declareAttack',
          payload: { playerId: 'p2', attackerId: initiateId, targetId: woundedId }
        });

        await ctx.script('dealDamage', { cardId: woundedId, amount: 1 });
        const readyId = await summon(ctx, 'p1', adept, LEFT, { index: 1 });
        const wallId =
          ctx.game.playerSystem.player1.boardSide.leftBattlefield.spaces[0].card!.id;

        expect(decide(ctx, skirmisherOptions)).toEqual({
          type: 'declareAttack',
          payload: { playerId: 'p2', attackerId: initiateId, targetId: wallId }
        });
        expect(readyId).not.toBe(wallId);
      });

      it('scores when there is nothing to attack', async () => {
        const ctx = await startTutorial();
        const initiateId = await summon(ctx, 'p2', initiate, LEFT);
        await giveInitiativeToAi(ctx);

        expect(decide(ctx, skirmisherOptions)).toEqual({
          type: 'score',
          payload: { playerId: 'p2', minionId: initiateId }
        });
      });
    });
  });

  describe('moving from the Base', () => {
    const moveInput = (cardId: string, zone: BattlefieldZone, index: number) => ({
      type: 'move',
      payload: { playerId: 'p2', cardId, zone, index }
    });

    it('comes before acting with the minions on the battlefields', async () => {
      const ctx = await startTutorial();
      await summon(ctx, 'p2', shrineKeeper, LEFT);
      const adeptId = await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE);
      await giveInitiativeToAi(ctx);

      expect(decide(ctx, { battlefields: [LEFT] })).toEqual(moveInput(adeptId, LEFT, 1));
    });

    it('goes to the battlefield where the AI is the most behind in influence', async () => {
      const ctx = await startTutorial();
      const adeptId = await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE);
      await summon(ctx, 'p1', shrineKeeper, LEFT);
      await ctx.script('setInfluence', { playerId: 'p1', zone: RIGHT, amount: 2 });
      await ctx.script('setInfluence', { playerId: 'p1', zone: LEFT, amount: 1 });
      await giveInitiativeToAi(ctx);

      expect(decide(ctx)).toEqual(moveInput(adeptId, RIGHT, 0));
    });

    it('then where the enemy minions have the most influence to score', async () => {
      const ctx = await startTutorial();
      const adeptId = await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE);
      await summon(ctx, 'p2', initiate, LEFT);
      await summon(ctx, 'p1', initiate, LEFT);
      await summon(ctx, 'p1', shrineKeeper, RIGHT, { exhausted: true });
      await summon(ctx, 'p1', adept, RIGHT, { index: 1 });
      await giveInitiativeToAi(ctx);

      expect(decide(ctx)).toEqual(moveInput(adeptId, RIGHT, 0));
    });

    it('only to the battlefields the mission uses', async () => {
      const ctx = await startTutorial();
      const adeptId = await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE);
      await ctx.script('setInfluence', { playerId: 'p1', zone: RIGHT, amount: 2 });
      await giveInitiativeToAi(ctx);

      expect(decide(ctx, { battlefields: [LEFT] })).toEqual(moveInput(adeptId, LEFT, 0));
    });
  });

  describe('playing cards from hand', () => {
    const playInput = (id: string) => ({
      type: 'declarePlayCard',
      payload: { playerId: 'p2', id }
    });

    it('comes before moving from the Base', async () => {
      const ctx = await startTutorial();
      await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE);
      const keeperId = await addToHand(ctx, shrineKeeper);
      await giveInitiativeToAi(ctx);

      expect(decide(ctx)).toEqual(playInput(keeperId));
    });

    it('plays the most expensive card it can pay for', async () => {
      const ctx = await startTutorial({ SHOULD_PAY_MANA: true });
      await addToHand(ctx, adept);
      const executionerId = await addToHand(ctx, executioner);
      await addToHand(ctx, colossus);
      await ctx.script('setMana', { playerId: 'p2', amount: 4 });
      await giveInitiativeToAi(ctx);

      expect(decide(ctx)).toEqual(playInput(executionerId));
    });

    it("follows the mission's priority", async () => {
      const ctx = await startTutorial();
      const adeptId = await addToHand(ctx, adept);
      await addToHand(ctx, executioner);
      await giveInitiativeToAi(ctx);

      const playPriority = (card: AnyCard) => (card.blueprintId === adept.id ? 2 : 1);
      expect(decide(ctx, { playPriority })).toEqual(playInput(adeptId));
    });

    it('never plays a card the priority leaves out', async () => {
      const ctx = await startTutorial();
      await addToHand(ctx, executioner);
      await giveInitiativeToAi(ctx);

      expect(decide(ctx, { playPriority: () => null })).toEqual({
        type: 'pass',
        payload: { playerId: 'p2' }
      });
    });

    it("doesn't play a minion when the Base is full", async () => {
      const ctx = await startTutorial();
      for (let index = 0; index < 6; index++) {
        await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE, { index, exhausted: true });
      }
      await addToHand(ctx, adept);
      await giveInitiativeToAi(ctx);

      expect(decide(ctx)).toEqual({ type: 'pass', payload: { playerId: 'p2' } });
    });
  });

  describe('its move', () => {
    it('is none while the player has the initiative', async () => {
      const ctx = await startTutorial();
      await summon(ctx, 'p2', shrineKeeper, LEFT);

      expect(decide(ctx)).toBeNull();
    });

    // playing a card waits for its position and targets, so the input isn't awaited
    const startPlaying = async (ctx: TutorialContext, cardId: string) => {
      void ctx.game.dispatch({
        type: 'declarePlayCard',
        payload: { playerId: 'p2', id: cardId }
      });
      await vi.waitFor(() =>
        expect(ctx.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
      );
    };

    it('puts the minion it plays on an empty space of its Base', async () => {
      const ctx = await startTutorial();
      await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE, { index: 0 });
      const keeperId = await addToHand(ctx, shrineKeeper);
      await giveInitiativeToAi(ctx);
      await startPlaying(ctx, keeperId);

      expect(decide(ctx)).toEqual({
        type: 'selectSpaceOnBoard',
        payload: {
          playerId: 'p2',
          id: ctx.game.playerSystem.player2.boardSide.base[1].id
        }
      });
    });

    it("aims its spells at the enemy's most influential minion", async () => {
      const ctx = await startTutorial();
      await summon(ctx, 'p1', adept, LEFT, { index: 0 });
      const keeperId = await summon(ctx, 'p1', shrineKeeper, LEFT, { index: 1 });
      const spellId = await addToHand(ctx, { id: 'tutorial-true-strike' });
      await giveInitiativeToAi(ctx);
      await startPlaying(ctx, spellId);

      expect(decide(ctx)).toEqual({
        type: 'selectCardOnBoard',
        payload: { playerId: 'p2', cardId: keeperId }
      });
    });

    it('replaces no card when it may replace some', async () => {
      const ctx = await startTutorial({ CARDS_MULLIGANED_PER_TURN: 2 });
      await addToHand(ctx, adept);
      await giveInitiativeToAi(ctx);
      // both players pass: the next turn starts with the replace
      void ctx.game.dispatch({ type: 'pass', payload: { playerId: 'p2' } });
      await vi.waitFor(() =>
        expect(ctx.game.interaction.getState()).toBe(INTERACTION_STATES.CHOOSING_CARDS)
      );

      expect(decide(ctx)).toEqual({
        type: 'chooseCards',
        payload: { playerId: 'p2', indices: [] }
      });

      await ctx.game.dispatch(decide(ctx)!);
      // the player hasn't chosen yet
      expect(decide(ctx)).toBeNull();
    });
  });

  describe('acting on its own', () => {
    it('plays until stopped', async () => {
      const { ctx } = await startTutorialWith(gameOptions());
      await summon(ctx, 'p2', adept, CARD_LOCATIONS.BASE);
      const stop = startTutorialAi(ctx, { delayMs: 0 });
      await giveInitiativeToAi(ctx);

      await vi.waitFor(() =>
        expect(ctx.game.playerSystem.player2.minionsInLeftBattlefield).toHaveLength(1)
      );
      stop();
      await ctx.game.dispatch({ type: 'pass', payload: { playerId: 'p1' } });
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(ctx.game.turnSystem.initiativePlayer.id).toBe('p2');
    });

    it("doesn't try an input that failed again: it passes instead", async () => {
      const { ctx, errors } = await startTutorialWith(gameOptions());
      await summon(ctx, 'p2', adept, LEFT, { index: 0 });
      await summon(ctx, 'p2', adept, LEFT, { index: 1, exhausted: true });
      // a minion can't attack its ally
      const attackAlly: TutorialAiProfile = minion => ({
        type: 'attack',
        target: minion.player.minionsInLeftBattlefield.find(ally => !ally.equals(minion))!
      });
      startTutorialAi(ctx, { delayMs: 0, defaultProfile: attackAlly });
      await giveInitiativeToAi(ctx);

      await vi.waitFor(() =>
        expect(ctx.game.inputSystem.serialize().at(-1)).toEqual({
          type: 'pass',
          payload: { playerId: 'p2' }
        })
      );
      expect(errors).toHaveLength(1);
    });
  });
});

describe('a full game against the AI', () => {
  // 15 collectable cards of the faction, 2 copies each, and 4 Locations
  const coreDeck = (factionId: DeckFactionId) => {
    const blueprints = Object.values(CARDS_DICTIONARY).filter(
      blueprint => blueprint.collectable && blueprint.setId === CARD_SETS.CORE
    );
    const cards = blueprints
      .filter(
        blueprint =>
          blueprint.kind !== CARD_KINDS.LOCATION &&
          'factionId' in blueprint &&
          blueprint.factionId === factionId
      )
      .slice(0, 15);
    const locations = blueprints
      .filter(blueprint => blueprint.kind === CARD_KINDS.LOCATION)
      .slice(0, 4);
    return {
      factionId,
      cards: [...cards, ...cards, ...locations].map(blueprint => ({
        blueprintId: blueprint.id,
        isFoil: false
      }))
    };
  };

  const startLiveGame = (rngSeed: string) =>
    startTutorialWith({
      id: 'tutorial-ai-live',
      rngSeed,
      history: [],
      overrides: {},
      players: [
        { id: 'p1', name: 'Player 1', deck: coreDeck(FACTION_IDS.LYONAR) },
        { id: 'p2', name: 'Kaleos', deck: coreDeck(FACTION_IDS.SONGHAI) }
      ]
    });

  // about 15 seconds each
  it.each(['live-seed-1', 'live-seed-2'])(
    'a full live-rules game between two AIs runs to its end (%s)',
    async rngSeed => {
      const { ctx, errors } = await startLiveGame(rngSeed);
      // a stand-in for the player, with the same rules
      const stopPlayer = startTutorialAi(ctx, { playerId: 'p1', delayMs: 0 });
      const stopAi = startTutorialAi(ctx, { delayMs: 0 });

      try {
        await vi.waitFor(
          () => expect(ctx.game.gamePhaseSystem.getState()).toBe(GAME_PHASES.GAME_END),
          { timeout: 50_000, interval: 50 }
        );
      } finally {
        stopPlayer();
        stopAi();
      }

      expect(errors).toEqual([]);
      expect(ctx.game.turnSystem.elapsedTurns).toBeGreaterThan(1);
    },
    60_000
  );
});
