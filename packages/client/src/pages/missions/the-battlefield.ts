import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_CORNER, SPEAKERS } from './speakers';
import { waitFor } from '@game/shared';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { MinionCard } from '@game/engine/src/card/entities/minion.entity';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import {
  enemySpaceId,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  hasTurnStarted,
  highlight,
  locationElement,
  minionSpaceElement,
  nthCardOf,
  passButtonElement,
  playerSpaceId,
  startGoal,
  startTutorialAi,
  suggestedBattlefieldSpaceElement,
  TUTORIAL_AI_PROFILES,
  type TutorialAiProfile,
  validateMovingMinion,
  validatePassing,
  validateScoringWith
} from '../../tutorial/tutorial-utils';

/**
 * Mission 1: The Battlefield, see docs/tutorial-rework.md (Mission 1).
 * Three exercises, each a game of its own that the player opens. There are no cards in hand: they come with
 * mana, in Mission 2.
 * 1A, guided: scoring, taking turns, moving, passing.
 * 1B, one turn: scoring with everyone ties, the Striker has to destroy the Initiate before it scores.
 * 1C, a skirmish of 3 turns: both only scoring and only attacking lose it.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const LANCER = 'tutorial-outpost-lancer';
const STRIKER = 'tutorial-outpost-striker';
const GUARD = 'tutorial-outpost-guard';
const INITIATE = 'tutorial-xaan-initiate';
const WATCHER = 'tutorial-xaan-watcher';
const BLADE = 'tutorial-xaan-blade';

// cards are looked up again every time: after a retry, the cards of the previous game are stale
const lancer = (ctx: TutorialContext, n = 0) =>
  nthCardOf<MinionCard>(ctx, 'player1', LANCER, n)!;
const initiate = (ctx: TutorialContext) =>
  nthCardOf<MinionCard>(ctx, 'player2', INITIATE)!;

const outpostElement = (ctx: TutorialContext) => locationElement(ctx, LEFT);

const influenceElement = (
  ctx: TutorialContext,
  player: 'player1' | 'player2'
) =>
  ctx.client.ui.DOMSelectors.influence(ctx.game.playerSystem[player].id, LEFT)
    .element;

// every exercise starts with both sides already facing each other on the battlefield
const deploy = async (
  ctx: TutorialContext,
  mine: string[],
  theirs: string[]
) => {
  const { player1, player2 } = ctx.game.playerSystem;
  for (const [index, blueprintId] of mine.entries()) {
    await ctx.script('summonMinion', {
      playerId: player1.id,
      blueprintId,
      spaceId: playerSpaceId(ctx, index),
      exhausted: false
    });
  }
  for (const [index, blueprintId] of theirs.entries()) {
    await ctx.script('summonMinion', {
      playerId: player2.id,
      blueprintId,
      spaceId: enemySpaceId(ctx, index),
      exhausted: false
    });
  }
};

const startKaleos = (ctx: TutorialContext, watcher: TutorialAiProfile) => {
  // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
  ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
    battlefields: [LEFT],
    profiles: {
      [INITIATE]: TUTORIAL_AI_PROFILES.scorer,
      [WATCHER]: watcher,
      [BLADE]: TUTORIAL_AI_PROFILES.stalker
    }
  });
};

const stopKaleos = (ctx: TutorialContext) => {
  ctx.meta.stopOpponentAi?.();
};

// between two exercises: the player only reads
const refuseEverything = () => ({
  isValid: false as const,
  reason: 'This exercise is over: read on.'
});

export const basicsTutorial: TutorialMission = {
  id: 'basics',
  name: 'Mission 1: The Battlefield',
  location: 'silverguard-outpost',
  tagline: 'Influence, scoring and attacking: how a battlefield is won.',
  nextMission: 'steel-and-shadow',
  options: {
    gameOptions: {
      players: [
        {
          id: 'p1',
          name: 'Argeon Highmane',
          deck: {
            cards: makeTutorialDeck([['tutorial-silverguard-outpost', 1]])
          }
        },
        {
          id: 'p2',
          name: 'Kaleos Xaan',
          deck: {
            cards: makeTutorialDeck([['tutorial-silverguard-outpost', 1]])
          }
        }
      ],
      rngSeed: 'tutorial-seed',
      history: [],
      overrides: {
        config: {
          SHOULD_ROTATE_LOCATIONS: false,
          SHUFFLE_DECK_ON_GAME_START: false,
          CARD_DRAW_MODE: 'fixed',
          CARDS_DRAWN_PER_TURN: 0,
          CARDS_MULLIGANED_PER_TURN: 0,
          INITIAL_HAND_SIZE: 0,
          START_OF_GAME_MULLIGANED_CARDS: 0
        }
      }
    },
    boardType: 'single',
    meta: {},
    steps: [
      // 1A. Score
      {
        id: 0,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup(ctx) {
          const { displayedElements } = ctx.client.ui;
          displayedElements.reserveZone = false;
          displayedElements.mana = false;
          displayedElements.playerLevel = false;
          displayedElements.battleLog = false;
          displayedElements.playerInfos = false;
          // revealed as they are explained
          displayedElements.passButton = false;
          displayedElements.victoryPoints = false;
          displayedElements.initiativeIndicator = false;

          await deploy(ctx, [LANCER], [INITIATE]);
          const { player1 } = ctx.game.playerSystem;
          await ctx.script('summonMinion', {
            playerId: player1.id,
            blueprintId: LANCER,
            // clear of the one on the battlefield, that it would cover
            spaceId: player1.boardSide.base[4].id,
            exhausted: false
          });
        },
        teardown() {},
        solveCondition: ctx => lancer(ctx).isExhausted,
        validateInput: (input, ctx) =>
          validateScoringWith(
            lancer(ctx),
            input,
            'Drag the Lancer on the battlefield onto the Location to score.'
          ),
        textBoxes: [
          {
            text: 'You command minions, and use their <b>influence</b> to take control of battlefields. Control them more often than your opponent, and you win.',
            speaker: SPEAKERS.welcome,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            text: 'Argeon. You will not hold this ground for long.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Influence',
            text: "The number at the top right of a minion is its <b>influence</b>. <b>Scoring</b> adds it to the minion's battlefield.<br />When the turn ends, the player with more influence there gets <b>1 Victory Point</b>.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.cardCommandment(lancer(ctx).id)
                  .element
              );
            }
          },
          {
            text: 'Your Lancer has 2 influence. Drag it onto the Location to <b>score</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, lancer(ctx)),
              to: outpostElement
            }
          }
        ]
      },
      {
        id: 1,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup() {},
        teardown() {},
        solveCondition: ctx => lancer(ctx, 1).isOnBattlefield,
        validateInput: (input, ctx) =>
          validateMovingMinion(lancer(ctx, 1), input, ctx, LEFT),
        textBoxes: [
          {
            rule: 'Ready and exhausted',
            text: "A minion is <b>ready</b> when a turn starts. Once it has scored, it is <b>exhausted</b>: it turns grey, and can't do anything else until the next turn.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              ctx.client.ui.displayedElements.initiativeIndicator = true;
              await waitFor(800);
              await ctx.opponent.score(initiate(ctx).id);
              await waitFor(500);
              highlight(ctx, minionSpaceElement(ctx, lancer(ctx)));
            }
          },
          {
            rule: 'Taking turns',
            text: 'Players take <b>one action each</b>, one after the other.<br />When influence is <b>tied</b> at the end of the turn, nobody gets the Victory Point.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, influenceElement(ctx, 'player2'));
            }
          },
          {
            rule: 'The Base',
            text: "Minions in a <b>Base</b> can't score, attack or be attacked.<br />A <b>ready</b> minion can <b>move</b> once per turn, between its Base and a battlefield. Moving doesn't exhaust it.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, minionSpaceElement(ctx, lancer(ctx, 1)));
            }
          },
          {
            text: 'Kaleos has scored too: 2 to 2. <b>Move</b> your second Lancer to the battlefield to break the tie.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, lancer(ctx, 1)),
              to: ctx => suggestedBattlefieldSpaceElement(ctx, LEFT, 1)
            }
          }
        ]
      },
      {
        id: 2,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup() {},
        teardown() {},
        solveCondition: ctx => lancer(ctx, 1).isExhausted,
        validateInput: (input, ctx) =>
          validateScoringWith(
            lancer(ctx, 1),
            input,
            'Drag your second Lancer onto the Location to score.'
          ),
        textBoxes: [
          {
            text: 'His Initiate is exhausted, so Kaleos passes. <b>Score</b> with your second Lancer.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.pass();
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, lancer(ctx, 1)),
              to: outpostElement
            }
          }
        ]
      },
      {
        id: 3,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup() {},
        teardown() {},
        solveCondition: hasTurnStarted(2),
        validateInput: input => validatePassing(input),
        textBoxes: [
          {
            rule: 'Ending the turn',
            text: 'A player with nothing left to do can <b>pass</b>. The turn ends when both players pass <b>in a row</b>.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              ctx.client.ui.displayedElements.passButton = true;
              await waitFor(800);
              await ctx.opponent.pass();
            }
          },
          {
            text: 'Kaleos has passed, and you lead 4 to 2. <b>End the turn</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: {
              type: 'element',
              element: passButtonElement,
              placement: 'top'
            },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, passButtonElement(ctx));
            }
          }
        ]
      },
      {
        id: 4,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        endsWithTexts: true,
        setup(ctx) {
          ctx.client.ui.displayedElements.victoryPoints = true;
        },
        teardown() {},
        solveCondition: () => false,
        validateInput: refuseEverything,
        textBoxes: [
          {
            text: 'The battlefield is yours this turn: <b>1 Victory Point</b>. It takes 7 to win a real game.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await waitFor(500);
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.victoryPoints(
                  ctx.game.playerSystem.player1.id
                ).element
              );
            }
          },
          {
            rule: 'A new turn',
            text: 'When a turn starts, influence is back to <b>0</b>, every minion is <b>ready</b> again, and the other player acts first.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, null);
            }
          }
        ]
      },
      // 1B. Attack
      {
        id: 5,
        newGame: {},
        canRetry: () => true,
        meta: {},
        async setup(ctx) {
          await deploy(ctx, [LANCER, STRIKER], [INITIATE, WATCHER]);
          startGoal(ctx);
          ctx.objective.show('Win the battlefield this turn');
          // striking the Striker down once it has scored would hand the turn to a player who only scores
          startKaleos(ctx, TUTORIAL_AI_PROFILES.scorer);
        },
        teardown: stopKaleos,
        solveCondition: ctx => hasMoreInfluenceWhenTurnEnded(ctx, LEFT),
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        getFailureReason: () =>
          'A minion that is destroyed <b>before it scores</b> adds no influence. Which of your minions loses the least by attacking instead of scoring?',
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            rule: 'Attacking',
            text: 'A minion can <b>attack</b> an enemy on its battlefield. It deals damage equal to its attack. If the enemy is <b>ready</b>, it <b>strikes back</b>.<br />Attacking <b>exhausts</b> a minion, like scoring: each turn, it does one <b>or</b> the other.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            text: 'If everyone scores, it is 3 to 3. Find a way to win: drag a minion onto an enemy to <b>attack</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      },
      {
        id: 6,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        endsWithTexts: true,
        setup(ctx) {
          ctx.objective.hide();
        },
        teardown() {},
        solveCondition: () => false,
        validateInput: refuseEverything,
        textBoxes: [
          {
            rule: 'Scorers and fighters',
            text: 'A minion destroyed <b>before</b> it scores adds nothing. Influence that is already scored <b>stays</b>, even if the minion is destroyed.<br />Some minions are better at scoring, others at fighting for them.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          }
        ]
      },
      // 1C. Skirmish
      {
        id: 7,
        newGame: {
          overrides: {
            config: {
              SHOULD_ROTATE_LOCATIONS: false,
              SHUFFLE_DECK_ON_GAME_START: false,
              CARD_DRAW_MODE: 'fixed',
              CARDS_DRAWN_PER_TURN: 0,
              CARDS_MULLIGANED_PER_TURN: 0,
              INITIAL_HAND_SIZE: 0,
              START_OF_GAME_MULLIGANED_CARDS: 0,
              VICTORY_POINTS_TO_WIN: 2,
              MAX_TURNS: 3
            }
          }
        },
        canRetry: () => true,
        meta: {},
        async setup(ctx) {
          await deploy(
            ctx,
            [LANCER, STRIKER, GUARD],
            [BLADE, WATCHER, INITIATE]
          );
          startGoal(ctx);
          const objective = 'Get 2 Victory Points in 3 turns';
          ctx.objective.show(
            ctx.retryCount > 0
              ? `${objective}. Hint: destroy the Xaan Blade early, before it attacks your exhausted minions.`
              : objective
          );
          startKaleos(ctx, TUTORIAL_AI_PROFILES.standard);
        },
        teardown: stopKaleos,
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx, 3),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            rule: 'Free attacks',
            text: "An <b>exhausted</b> minion doesn't strike back: the attacker takes no damage.<br /><b>Damage stays</b> from one turn to the next.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            text: "Watch out for the <b>Xaan Blade</b>, on the left. Once one of your minions is exhausted, it will attack it, since it can't strike back. Choose who scores, and when.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      }
    ]
  }
};
