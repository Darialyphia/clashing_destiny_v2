import type { TutorialMission } from '.';
import { getRulesOf, makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_CORNER, SPEAKERS } from './speakers';
import { artifactsAndSecretsTutorial } from './artifacts-and-secrets';
import { basicsTutorial } from './the-battlefield';
import { cardsAndManaTutorial } from './cards-and-mana';
import { moreManaLessManaTutorial } from './more-mana-less-mana';
import { twoBattlefieldsTutorial } from './two-battlefields';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import type { PlayerOptions } from '@game/engine/src/player/player.entity';
import {
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';
import { GAME_EVENTS } from '@game/engine/src/game/game.events';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import {
  findCardInHand,
  hasLostGame,
  hasTurnStarted,
  startMatchAi
} from '../../tutorial/tutorial-utils';

/**
 * Mission 6: The Match, see docs/tutorial-rework.md (Mission 6).
 * A real game: live rules, shuffled decks, and the AI of the real game. Nothing is scripted, the Lieutenant only
 * reminds the player of a rule the first time that it matters.
 * It has to be won, and Kaleos gets easier after each defeat. What makes him easier is a deck with less influence:
 * the AI is as good as usual with cheap Initiates, and mistakes alone hardly change who wins.
 * Measured AI against AI, with two stand-ins for a beginner (64 games each time): they win 58% of the first
 * matches, 80% of the second ones and 98% of the next ones. The best AI wins 9 out of 10 against a deck like the first.
 * Measure it again after a change to the decks.
 */

const PLAYER_DECK: Array<[string, number]> = [
  ['tutorial-moonlit-pass', 1],
  ['tutorial-sunforge-arena', 1],
  ['tutorial-outpost-recruit', 5],
  ['tutorial-outpost-lancer', 4],
  ['tutorial-outpost-striker', 2],
  ['tutorial-outpost-guard', 3],
  ['tutorial-outpost-cavalier', 4],
  ['tutorial-outpost-captain', 3],
  ['tutorial-outpost-champion', 1],
  ['tutorial-argeon-highmane', 1],
  ['tutorial-quartermaster', 2],
  ['tutorial-songhai-deserter', 2],
  ['tutorial-focused-strike', 1],
  ['tutorial-hidden-ward', 1],
  ['tutorial-war-banner', 1]
];

const KALEOS_LOCATIONS: Array<[string, number]> = [
  ['tutorial-xaan-gardens', 1],
  ['tutorial-mistveil-marsh', 1]
];

type Difficulty = {
  deck: Array<[string, number]>;
  /** how often he plays his second or third best move */
  mistakeChance: number;
};

/** The first match, the second one, and all the next ones. */
const DIFFICULTIES: Difficulty[] = [
  {
    deck: [
      ['tutorial-xaan-initiate', 2],
      ['tutorial-xaan-blade', 10],
      ['tutorial-xaan-watcher', 11],
      ['tutorial-xaan-raider', 3],
      ['tutorial-xaan-guardian', 1],
      ['tutorial-kaleos-xaan', 1],
      ['tutorial-xaan-snare', 2]
    ],
    mistakeChance: 0.25
  },
  {
    deck: [
      ['tutorial-xaan-initiate', 1],
      ['tutorial-xaan-blade', 11],
      ['tutorial-xaan-watcher', 13],
      ['tutorial-xaan-raider', 2],
      ['tutorial-xaan-guardian', 1],
      ['tutorial-kaleos-xaan', 1],
      ['tutorial-xaan-snare', 1]
    ],
    mistakeChance: 0.5
  },
  {
    deck: [
      ['tutorial-xaan-blade', 13],
      ['tutorial-xaan-watcher', 15],
      ['tutorial-xaan-raider', 1],
      ['tutorial-kaleos-xaan', 1]
    ],
    mistakeChance: 0.5
  }
];

const getDifficulty = (retryCount: number) =>
  DIFFICULTIES[Math.min(retryCount, DIFFICULTIES.length - 1)];

const makePlayers = (retryCount: number): [PlayerOptions, PlayerOptions] => [
  {
    id: 'p1',
    name: 'Argeon Highmane',
    deck: {
      factionId: FACTION_IDS.LYONAR,
      cards: makeTutorialDeck(PLAYER_DECK)
    }
  },
  {
    id: 'p2',
    name: 'Kaleos Xaan',
    deck: {
      factionId: FACTION_IDS.SONGHAI,
      cards: makeTutorialDeck([
        ...KALEOS_LOCATIONS,
        ...getDifficulty(retryCount).deck
      ])
    }
  }
];

/** The first match is the same for everyone. Each defeat brings another shuffle. */
const getSeed = (retryCount: number) => `the-match-${retryCount}`;

const isPlaying = (ctx: TutorialContext) =>
  ctx.game.gamePhaseSystem.getState() === GAME_PHASES.MAIN;

const isReplacingOpeningHand = (ctx: TutorialContext) =>
  ctx.game.turnSystem.elapsedTurns === 0 &&
  ctx.game.interaction.getState() === INTERACTION_STATES.CHOOSING_CARDS;

/** During a turn: a card that can still be replaced isn't worth a word. */
const hasInHand = (blueprintId: string) => (ctx: TutorialContext) =>
  isPlaying(ctx) && !!findCardInHand(ctx, blueprintId);

const hasKaleosPlacedSecret = (ctx: TutorialContext) => {
  const { leftBattlefield, rightBattlefield } =
    ctx.game.playerSystem.player2.boardSide;
  return !!leftBattlefield.secretCard || !!rightBattlefield.secretCard;
};

const LAST_TURN = 8;

/** Nothing else on the screen counts the turns. */
const getObjective = (ctx: TutorialContext) => {
  const { VICTORY_POINTS_TO_WIN, MAX_TURNS } = ctx.game.config;
  const turn = ctx.game.turnSystem.elapsedTurns + 1;
  return `Reach ${VICTORY_POINTS_TO_WIN} Victory Points, or lead when turn ${MAX_TURNS} ends.<br><b>Turn ${turn} of ${MAX_TURNS}</b>`;
};

export const finalClashTutorial: TutorialMission = {
  id: 'final-clash',
  name: 'Mission 6: The Match',
  location: 'field-of-broken-blades',
  tagline: 'A whole match against Kaleos, with everything you have learned.',
  options: {
    knownRules: getRulesOf([
      basicsTutorial,
      cardsAndManaTutorial,
      moreManaLessManaTutorial,
      twoBattlefieldsTutorial,
      artifactsAndSecretsTutorial
    ]),
    gameOptions: {
      players: makePlayers(0),
      rngSeed: getSeed(0),
      history: [],
      // the live rules
      overrides: { config: { MAX_TURNS: LAST_TURN } }
    },
    boardType: 'double',
    meta: {},
    steps: [
      {
        id: 0,
        canRetry: () => true,
        meta: {},
        getRetryGame: retryCount => ({
          players: makePlayers(retryCount),
          rngSeed: getSeed(retryCount)
        }),
        setup(ctx) {
          const { displayedElements } = ctx.client.ui;
          displayedElements.reserveZone = true;
          displayedElements.mana = true;
          displayedElements.playerLevel = false;
          displayedElements.battleLog = true;
          ctx.objective.show(getObjective(ctx));
          ctx.game.on(GAME_EVENTS.TURN_START, async () => {
            ctx.objective.update(getObjective(ctx));
          });
          // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
          ctx.meta.stopKaleos = startMatchAi(ctx, {
            mistakeChance: getDifficulty(ctx.retryCount).mistakeChance
          });
        },
        teardown(ctx) {
          ctx.meta.stopKaleos?.();
        },
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: hasLostGame,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'No more exercises, Argeon. A whole match, to the end.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Winning a match',
            text: 'The first player with <b>7 Victory Points</b> wins. If nobody has 7 when turn 8 ends, the player with more Victory Points wins.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          }
        ],
        reminders: [
          {
            rule: 'The opening hand',
            text: 'Before the first turn, you can replace up to <b>3 cards</b>. Keep the ones that you can pay for together: the most expensive ones can come later.',
            anchor: LIEUTENANT_CORNER,
            isRelevant: isReplacingOpeningHand
          },
          {
            text: 'Your <b>Quartermaster</b> Reserves a card: you start the next turn with 6 cards, and the mana that they provide.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            isRelevant: hasInHand('tutorial-quartermaster')
          },
          {
            text: "Your <b>War Banner</b> helps once per turn, twice in all. Use it on a minion that <b>hasn't scored yet</b>.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            isRelevant: hasInHand('tutorial-war-banner')
          },
          {
            text: 'Your <b>Hidden Ward</b> costs 1 mana now, and 2 more when he attacks there: keep them.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            isRelevant: hasInHand('tutorial-hidden-ward')
          },
          {
            text: 'Kaleos has placed a Secret. If he has kept 2 mana, score there first with a minion that <b>survives 3 damage</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            isRelevant: hasKaleosPlacedSecret
          },
          {
            text: 'This is the <b>last turn</b>: whoever has more Victory Points when it ends wins the match.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            isRelevant: ctx => isPlaying(ctx) && hasTurnStarted(LAST_TURN)(ctx)
          }
        ]
      }
    ]
  }
};
