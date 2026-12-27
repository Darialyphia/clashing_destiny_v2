import type { AnyCard } from '@game/engine/src/card/entities/card.entity';
import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_ABOVE_DECK, SPEAKERS } from './speakers';
import { waitFor } from '@game/shared';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { tutorialVeiledSnare } from '@game/engine/src/card/sets/tutorial/secrets/veiled-snare';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import {
  cardInHandElement,
  cardOnBoardElement,
  emptyBaseSpaceElement,
  getEmptyBaseSpaces,
  getLocationCard,
  goToNextStepOnCardChoice,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  hasTurnStarted,
  highlight,
  locationElement,
  makeOpponentPassUntilNextTurn,
  minionSpaceElement,
  nthCardOf,
  passButtonElement,
  skirmishObjective,
  startGoal,
  startTutorialAi,
  suggestedBattlefieldSpaceElement,
  TUTORIAL_AI_PROFILES,
  validateMovingMinion,
  validatePassing,
  validatePlayingCard,
  validatePlayingSecret,
  validateReplacing,
  validateScoringWith,
  type BattlefieldZone
} from '../../tutorial/tutorial-utils';

/**
 * Mission 4: Two Fronts, see docs/tutorial-plan.md (Mission 4).
 * Teaches the double board: each battlefield gives its own Victory Point, minions only fight on their own battlefield,
 * giving up a battlefield, switching battlefields through the Base, Flanking, and Secrets, the player's and Kaleos's.
 * Ends with a one-turn puzzle (win both battlefields despite Kaleos's Veiled Snare) and a 2-turn skirmish.
 * Both decks are unshuffled: the hands below come from their order. The guided turns keep every card at the
 * per-turn replace, so the puzzle always gets the same hand.
 * Initiative alternates every turn: the player acts first on turns 1, 3 and 5, Kaleos on turns 2 and 4.
 * Victory Points: 1 each on turn 1 (Kaleos's left, the player's right); Kaleos's on turn 2 (the left; nobody scores
 * on the right, where his Secret waits). Winning both battlefields in the puzzle makes it 3 to 2, so the skirmish
 * asks for 1 more Victory Point before Kaleos takes 2.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

// where the Lieutenant speaks from: off the board, above our deck
const LIEUTENANT_CORNER = LIEUTENANT_ABOVE_DECK;

const PUZZLE_OBJECTIVE = 'Win both battlefields this turn';
const PUZZLE_HINT =
  'let a soldier you can spare spring his trap before the Knight scores.';
const SKIRMISH_HINT =
  'his Executioners hunt exhausted soldiers, and his Secrets strike the first to score.';

const PLAYER_DECK: Array<[string, number]> = [
  // the left Location: the player acts first on turn 1
  ['tutorial-silverguard-outpost', 1],
  // the opening hand, kept until turn 3: 10 mana
  ['tutorial-holy-immolation', 1],
  ['tutorial-windblade-adept', 1],
  ['tutorial-sunstone-templar', 1],
  ['tutorial-true-strike', 1],
  ['tutorial-quartermaster', 1],
  // drawn on turn 3, for the puzzle
  ['tutorial-windblade-adept', 1],
  ['tutorial-silverguard-knight', 1],
  // the skirmish
  ['tutorial-azurite-lion', 1],
  ['tutorial-true-strike', 1],
  ['tutorial-sunstone-templar', 1],
  ['tutorial-windblade-adept', 1],
  ['tutorial-holy-immolation', 1],
  ['tutorial-silverguard-knight', 1],
  ['tutorial-windblade-adept', 1],
  ['tutorial-true-strike', 1],
  ['tutorial-azurite-lion', 1],
  ['tutorial-sunstone-templar', 1]
];

const KALEOS_DECK: Array<[string, number]> = [
  // the right Location
  ['tutorial-windcliffe-watch', 1],
  // his opening hand: the Snare is laid on turn 2, the rest waits for the skirmish
  ['tutorial-veiled-snare', 1],
  ['tutorial-executioner', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-executioner', 1],
  // drawn on turn 3
  ['tutorial-kaleos-warden', 1],
  // the skirmish
  ['tutorial-veiled-snare', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-executioner', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-kaleos-warden', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1]
];

const copiesInDeck = (deck: Array<[string, number]>, blueprintId: string) =>
  deck
    .filter(([id]) => id === blueprintId)
    .reduce((total, [, count]) => total + count, 0);

// a minion summoned on the board when the mission starts. Its copies in the deck were created before it
const startingMinion = (
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string
) =>
  nthCardOf(
    ctx,
    player,
    blueprintId,
    copiesInDeck(player === 'player1' ? PLAYER_DECK : KALEOS_DECK, blueprintId)
  )!;

// cards are looked up again every time: after a retry, the cards of the previous game are stale
const knight = (ctx: TutorialContext) =>
  startingMinion(ctx, 'player1', 'tutorial-silverguard-knight');

const lion = (ctx: TutorialContext) =>
  startingMinion(ctx, 'player1', 'tutorial-azurite-lion');

const holyImmolation = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player1', 'tutorial-holy-immolation')!;

// the Adept of the opening hand, played on turn 2. The deck holds others
const adept = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-windblade-adept')!;

const warden = (ctx: TutorialContext) =>
  startingMinion(ctx, 'player2', 'tutorial-kaleos-warden');

const initiate = (ctx: TutorialContext) =>
  startingMinion(ctx, 'player2', 'tutorial-xaan-initiate');

// destroyed by Holy Immolation on turn 2
const executioner = (ctx: TutorialContext) =>
  startingMinion(ctx, 'player2', 'tutorial-executioner');

const snare = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player2', 'tutorial-veiled-snare')!;

// what Veiled Snare still costs when it springs: the rest of its cost, after the part paid to place it
const snareLeftoverCost = (ctx: TutorialContext) =>
  tutorialVeiledSnare.manaCost - ctx.game.config.SECRET_UPFRONT_COST;

const kaleosSecretElement = (ctx: TutorialContext) => {
  const secret =
    ctx.game.playerSystem.player2.boardSide.rightBattlefield.secretCard;
  return secret ? cardOnBoardElement(ctx, secret) : null;
};

const emptyEnemyIndex = (ctx: TutorialContext, zone: BattlefieldZone) => {
  const { boardSide } = ctx.game.playerSystem.player2;
  const battlefield =
    zone === LEFT ? boardSide.leftBattlefield : boardSide.rightBattlefield;
  return battlefield.spaces.find(space => space.isEmpty)!.index;
};

// the guided turns keep every card, so the puzzle gets the same hand every time
const validateKeepingHand = (input: SerializedInput, ctx: TutorialContext) =>
  validateReplacing(
    input,
    ctx,
    [],
    'Keep every card this turn: confirm without picking any.'
  );

export const twoFrontsTutorial: TutorialMission = {
  id: 'two-fronts',
  name: 'Mission 4: Two Fronts',
  location: 'vanguard-summit',
  tagline:
    'The front splits in two. Hold both battlefields, or choose which one to give up.',
  nextMission: 'final-clash',
  options: {
    gameOptions: {
      players: [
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
            cards: makeTutorialDeck(KALEOS_DECK)
          }
        }
      ],
      rngSeed: 'tutorial-seed',
      history: [],
      overrides: {
        config: {
          SHOULD_ROTATE_LOCATIONS: false,
          SHUFFLE_DECK_ON_GAME_START: false,
          CARD_DRAW_MODE: 'threshold',
          CARDS_DRAWN_PER_TURN: 5,
          CARDS_MULLIGANED_PER_TURN: 2,
          INITIAL_HAND_SIZE: 5,
          START_OF_GAME_MULLIGANED_CARDS: 0,
          VICTORY_POINTS_TO_WIN: 4,
          MAX_TURNS: 5,
          SHOULD_PAY_MANA: true
        }
      }
    },
    boardType: 'double',
    meta: {},
    steps: [
      // Turn 1, the player acts first
      {
        id: 0,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup(ctx) {
          const { displayedElements } = ctx.client.ui;
          displayedElements.reserveZone = true;
          displayedElements.mana = true;
          displayedElements.playerLevel = false;
          displayedElements.battleLog = true;

          const { player1, player2 } = ctx.game.playerSystem;
          await ctx.script('summonMinion', {
            playerId: player1.id,
            blueprintId: 'tutorial-azurite-lion',
            spaceId: player1.boardSide.leftBattlefield.spaces[1].id,
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player1.id,
            blueprintId: 'tutorial-silverguard-knight',
            spaceId: player1.boardSide.base[2].id,
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player2.id,
            blueprintId: 'tutorial-kaleos-warden',
            spaceId: player2.boardSide.leftBattlefield.spaces[1].id,
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player2.id,
            blueprintId: 'tutorial-xaan-initiate',
            spaceId: player2.boardSide.base[2].id,
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player2.id,
            blueprintId: 'tutorial-executioner',
            spaceId: player2.boardSide.base[3].id,
            exhausted: false
          });
        },
        teardown() {},
        solveCondition(ctx) {
          return knight(ctx).location === RIGHT;
        },
        validateInput(input, ctx) {
          return validateMovingMinion(knight(ctx), input, ctx, RIGHT);
        },
        textBoxes: [
          {
            text: 'Two outposts, Argeon. You cannot hold both.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            text: 'Each battlefield gives a <b>VICTORY POINT</b> to whoever has more influence there when the turn ends. Nobody holds the right: <b>MOVE</b> the Knight there.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => minionSpaceElement(ctx, knight(ctx)),
              to: ctx => suggestedBattlefieldSpaceElement(ctx, RIGHT, 1)
            }
          }
        ]
      },
      {
        id: 1,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return knight(ctx).isExhausted;
        },
        validateInput(input, ctx) {
          return validateScoringWith(
            knight(ctx),
            input,
            'Drag the Silverguard Knight onto the Location of the right battlefield to score.'
          );
        },
        textBoxes: [
          {
            text: 'He crowds the left: 4 influence against our Lion’s 2. We will not win it this turn.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.move(
                initiate(ctx).id,
                LEFT,
                emptyEnemyIndex(ctx, LEFT)
              );
            }
          },
          {
            text: 'But soldiers only fight on their own battlefield: none of his can reach the Knight. <b>SCORE</b> with him.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => minionSpaceElement(ctx, knight(ctx)),
              to: ctx => locationElement(ctx, RIGHT)
            }
          }
        ]
      },
      {
        id: 2,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          // Kaleos is done once his Warden has scored
          makeOpponentPassUntilNextTurn(ctx);
          // the next turn starts with the per-turn replace
          goToNextStepOnCardChoice(ctx);
        },
        teardown() {},
        solveCondition: () => false,
        validateInput(input, ctx) {
          // the replace can come before the next step starts
          if (input.type === 'chooseCards') {
            return validateKeepingHand(input, ctx);
          }
          return validatePassing(input);
        },
        textBoxes: [
          {
            text: 'Leave the left to him, and keep the Lion ready. One battlefield each: <b>PASS</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: {
              type: 'element',
              element: passButtonElement,
              placement: 'top'
            },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.score(warden(ctx).id);
              highlight(ctx, passButtonElement(ctx));
            }
          }
        ]
      },
      // Turn 2, Kaleos acts first. It starts with the per-turn replace
      {
        id: 3,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition: hasTurnStarted(2),
        validateInput(input, ctx) {
          return validateKeepingHand(input, ctx);
        },
        textBoxes: [
          {
            text: 'One Victory Point each. Keep every card this turn, Commander: we will need them all. <b>CONFIRM</b> without replacing any.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            async onEnter(ctx) {
              highlight(ctx, null);
              await ctx.opponent.chooseCards([]);
            }
          }
        ]
      },
      {
        id: 4,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return lion(ctx).location === RIGHT;
        },
        validateInput(input, ctx) {
          return validateMovingMinion(lion(ctx), input, ctx, RIGHT);
        },
        textBoxes: [
          {
            text: 'The left is his again. Our Lion is wasted there.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.score(warden(ctx).id);
            }
          },
          {
            text: 'To change battlefields, a soldier goes back to the Base first: two turns. But the Lion has <b>FLANKING</b>: <b>MOVE</b> it straight to the right.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => minionSpaceElement(ctx, lion(ctx)),
              to: ctx => suggestedBattlefieldSpaceElement(ctx, RIGHT, 0)
            }
          }
        ]
      },
      {
        id: 5,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return holyImmolation(ctx).location === RIGHT;
        },
        validateInput(input, ctx) {
          return validatePlayingSecret(holyImmolation(ctx), input, ctx, RIGHT);
        },
        textBoxes: [
          {
            text: 'An Executioner, about to strike our Knight. Answer in kind: drag <b>Holy Immolation</b> onto the right Location. A <b>SECRET</b> stays face down until it springs.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.move(
                executioner(ctx).id,
                RIGHT,
                emptyEnemyIndex(ctx, RIGHT)
              );
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, holyImmolation(ctx)),
              to: ctx => locationElement(ctx, RIGHT)
            }
          }
        ]
      },
      {
        id: 6,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return adept(ctx).isOnBoard;
        },
        validateInput(input, ctx) {
          return validatePlayingCard(
            adept(ctx),
            input,
            ctx,
            getEmptyBaseSpaces(ctx)
          );
        },
        textBoxes: [
          {
            text: 'A <b>SECRET</b> stays face down until it its trigger condition is fulfilled.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: false,
            async onEnter(ctx) {
              highlight(ctx, null);
            }
          },
          {
            text: 'To play it , you spend 1 of its mana cost. The remainder is spent when it triggers.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: false
          },
          {
            text: 'What ?! A Secret ?',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              await waitFor(800);
              await ctx.opponent.attack(executioner(ctx).id, knight(ctx).id);
            }
          },
          {
            text: "We successfully counter the executor's attack. Summon reinforcements: <b>PLAY</b> the Windblade Adept.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => cardInHandElement(ctx, adept(ctx)),
              to: emptyBaseSpaceElement
            }
          }
        ]
      },
      {
        id: 7,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          // Kaleos is done once his Secret is laid
          makeOpponentPassUntilNextTurn(ctx);
          // the next turn starts with the per-turn replace
          goToNextStepOnCardChoice(ctx);
        },
        teardown(ctx) {
          highlight(ctx, null);
        },
        solveCondition: () => false,
        validateInput(input, ctx) {
          if (input.type === 'chooseCards') {
            return validateKeepingHand(input, ctx);
          }
          return validatePassing(
            input,
            'Do not score into his trap blind: pass.'
          );
        },
        textBoxes: [
          {
            text: 'Two can play this game. I got tricks of my own.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              // not awaited: playing the card waits for its Location to be selected
              void ctx.opponent.playCard(snare(ctx).id);
              await waitFor(500);
              await ctx.opponent.selectCard(getLocationCard(ctx, RIGHT).id);
              await waitFor(500);
              highlight(ctx, kaleosSecretElement(ctx));
            }
          },
          {
            text: 'He hid a Secret on the right. We only know it is there. Let us not score into it blind: <b>PASS</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: {
              type: 'element',
              element: passButtonElement,
              placement: 'top'
            },
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      },
      // Turn 3, the player acts first. It starts with the per-turn replace
      {
        id: 8,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition: hasTurnStarted(3),
        validateInput(input, ctx) {
          return validateKeepingHand(input, ctx);
        },
        textBoxes: [
          {
            text: 'He took the left, and nobody scored on the right. Keep our hand again, Commander: <b>CONFIRM</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            async onEnter(ctx) {
              await ctx.opponent.chooseCards([]);
            }
          }
        ]
      },
      // the puzzle, against the tutorial AI
      {
        id: 9,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          ctx.objective.show(
            ctx.retryCount > 0
              ? `${PUZZLE_OBJECTIVE}. Hint: ${PUZZLE_HINT}`
              : PUZZLE_OBJECTIVE
          );
        },
        teardown(ctx) {
          ctx.meta.stopOpponentAi?.();
        },
        solveCondition: ctx => hasMoreInfluenceWhenTurnEnded(ctx, 'both'),
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'Come and take the right, Highmane. If you dare.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
              ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
                profiles: {
                  'tutorial-kaleos-warden': TUTORIAL_AI_PROFILES.scorer,
                  'tutorial-xaan-initiate': TUTORIAL_AI_PROFILES.skirmisher
                },
                // he keeps his mana: his Snare takes the rest of its cost when it springs
                playPriority: () => null
              });
            }
          },
          {
            // shown right away after a retry
            text: 'Both battlefields this turn, Commander. Whatever he hid on the right strikes the first soldier who scores there.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      },
      // Turns 4 and 5: the skirmish, against the tutorial AI
      {
        id: 10,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          highlight(ctx, null);
          startGoal(ctx);
          ctx.objective.show(skirmishObjective(ctx, SKIRMISH_HINT));
        },
        teardown(ctx) {
          ctx.meta.stopOpponentAi?.();
        },
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx, 2),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'Both outposts, Argeon? Then I will take them back.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            async onEnter(ctx) {
              // his reserves hold the right, behind a new Snare: he can't sweep both battlefields without them
              const { player2 } = ctx.game.playerSystem;
              const { rightBattlefield } = player2.boardSide;
              // read before the scripts run: they may only run once this input is over
              const spaces = rightBattlefield.spaces
                .filter(space => space.isEmpty)
                .slice(0, 2);
              const hasSecret = !!rightBattlefield.secretCard;
              for (const space of spaces) {
                await ctx.script('summonMinion', {
                  playerId: player2.id,
                  blueprintId: 'tutorial-xaan-sentry',
                  spaceId: space.id,
                  exhausted: false
                });
              }
              if (!hasSecret) {
                await ctx.script('placeSecret', {
                  playerId: player2.id,
                  blueprintId: 'tutorial-veiled-snare',
                  zone: RIGHT
                });
              }
              ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
                profiles: {
                  'tutorial-executioner': TUTORIAL_AI_PROFILES.hunter,
                  'tutorial-kaleos-warden': TUTORIAL_AI_PROFILES.scorer,
                  'tutorial-xaan-initiate': TUTORIAL_AI_PROFILES.skirmisher,
                  'tutorial-xaan-sentry': TUTORIAL_AI_PROFILES.scorer
                },
                // the most expensive card first, keeping the mana his Snare takes when it springs
                playPriority: card =>
                  card.player.mana - card.manaCost >= snareLeftoverCost(ctx)
                    ? card.manaCost
                    : null
              });
            }
          },
          {
            // shown right away after a retry
            text: 'One more Victory Point wins the day. Hold one battlefield, and do not let him take both.',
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
