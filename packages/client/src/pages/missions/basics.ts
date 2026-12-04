import type { MinionCard } from '@game/engine/src/card/entities/minion.entity';
import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { SPEAKERS } from './speakers';
import { waitFor } from '@game/shared';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type {
  TutorialContext,
  TutorialStepValidationResult
} from '@game/engine/src/tutorial/v2/tutorial';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import { GAME_PHASES } from '@game/engine/src/game/game.enums';
import {
  cardInHandElement,
  emptyBaseSpaceElement,
  getEmptyBaseSpaces,
  getLocationCard,
  hasRunOutOfTurns,
  minionSpaceElement,
  startGoal,
  startTutorialAi,
  suggestedBattlefieldSpaceElement,
  TUTORIAL_AI_PROFILES,
  validateMovingMinion,
  validatePlayingCard
} from '../../tutorial/tutorial-utils';

const SCORE_WITH_LIEUTENANT = 'Drag the Lieutenant onto the Outpost to score.';

const PUZZLE_OBJECTIVE = 'Have more influence than Kaleos when the turn ends';

/**
 * Mission 1: The Outpost, see docs/tutorial-plan.md (Mission 1).
 * Teaches moving, scoring, influence, Victory Points, initiative, passing, playing a minion
 * and attacking an exhausted enemy, then ends with a one-turn puzzle.
 * Initiative alternates every turn: the player acts first on turns 1 and 3, Kaleos on turns 2 and 4.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

// cards are looked up again every time: after a retry, the cards of the previous game are stale
const findMinion = (
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string
) =>
  ctx.game.playerSystem[player].minions.find(
    minion => minion.blueprintId === blueprintId
  ) as MinionCard | undefined;

// wherever the card is: in hand, being played or on the board. Only for cards a side has one of
const findCard = (
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string
) =>
  ctx.game.cardSystem.cards.find(
    card =>
      card.blueprintId === blueprintId &&
      card.player.equals(ctx.game.playerSystem[player])
  );

const lieutenant = (ctx: TutorialContext) =>
  findMinion(ctx, 'player1', 'tutorial-lieutenant')!;

// drawn on turn 2
const adept = (ctx: TutorialContext) =>
  findCard(ctx, 'player1', 'tutorial-windblade-adept') as
    | MinionCard
    | undefined;

// the Initiate that holds the Outpost from the start. The puzzle brings a second one
const firstInitiate = (ctx: TutorialContext) =>
  findCard(ctx, 'player2', 'tutorial-xaan-initiate') as MinionCard;

// the Shrine Keeper of turn 2. The puzzle brings a second one
const firstKeeper = (ctx: TutorialContext) =>
  findCard(ctx, 'player2', 'tutorial-shrine-keeper') as MinionCard;

// the main phase of a turn has started. Turns count from 1
const hasTurnStarted = (turn: number) => (ctx: TutorialContext) =>
  ctx.game.turnSystem.elapsedTurns === turn - 1 &&
  ctx.game.gamePhaseSystem.getState() === GAME_PHASES.MAIN;

const outpostElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.cardOnBoard(getLocationCard(ctx, LEFT).id).element;

const validateScoringWith = (
  minion: MinionCard,
  input: SerializedInput,
  reason: string
): TutorialStepValidationResult =>
  input.type === 'score' && input.payload.minionId === minion.id
    ? { isValid: true }
    : { isValid: false, reason };

const validatePassing = (
  input: SerializedInput,
  reason = 'Pass to end the turn.'
): TutorialStepValidationResult =>
  input.type === 'pass' ? { isValid: true } : { isValid: false, reason };

const highlight = (ctx: TutorialContext, element: HTMLElement | null) => {
  ctx.client.ui.highlightedElement = element;
};

const passButtonElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.passButton.element;

export const basicsTutorial: TutorialMission = {
  id: 'basics',
  name: 'Mission 1: The Outpost',
  options: {
    gameOptions: {
      players: [
        {
          id: 'p1',
          name: 'Argeon Highmane',
          // no cards to draw: the steps give the player each card when the mission needs it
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
          CARDS_DRAWN_PER_TURN: 1,
          CARDS_MULLIGANED_PER_TURN: 0,
          INITIAL_HAND_SIZE: 0,
          START_OF_GAME_MULLIGANED_CARDS: 0,
          VICTORY_POINTS_TO_WIN: 2,
          MAX_TURNS: 4,
          SHOULD_PAY_MANA: false
        }
      }
    },
    boardType: 'single',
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
          displayedElements.reserveZone = false;
          displayedElements.mana = false;
          displayedElements.playerLevel = false;
          displayedElements.battleLog = false;
          // revealed during the mission
          displayedElements.passButton = false;
          displayedElements.victoryPoints = false;
          displayedElements.initiativeIndicator = false;

          const { player1, player2 } = ctx.game.playerSystem;
          await ctx.script('summonMinion', {
            playerId: player1.id,
            blueprintId: 'tutorial-lieutenant',
            spaceId: player1.boardSide.base[2].id,
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player2.id,
            blueprintId: 'tutorial-xaan-initiate',
            spaceId: player2.boardSide.leftBattlefield.spaces[1].id,
            exhausted: false
          });
        },
        teardown() {},
        solveCondition(ctx) {
          return lieutenant(ctx).isOnBattlefield;
        },
        validateInput(input, ctx) {
          return validateMovingMinion(lieutenant(ctx), input, ctx, LEFT);
        },
        textBoxes: [
          {
            text: 'This outpost belongs to the Songhai now, Highmane.',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true
          },
          {
            text: 'Not while I stand! Send me in, Commander: <b>MOVE</b> me to the battlefield.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'right' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => minionSpaceElement(ctx, lieutenant(ctx)),
              // the space facing the Initiate
              to: ctx => suggestedBattlefieldSpaceElement(ctx, LEFT, 1)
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
          return lieutenant(ctx).isExhausted;
        },
        validateInput(input, ctx) {
          return validateScoringWith(
            lieutenant(ctx),
            input,
            SCORE_WITH_LIEUTENANT
          );
        },
        textBoxes: [
          {
            text: 'Now plant our banner: drag me onto the Outpost to <b>SCORE</b>.',
            speaker: SPEAKERS.lieutenant,
            // on the left: the influence counters are on the right of the battlefield
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            // moving gave Kaleos the initiative: the box shows once he has waited
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.pass();
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, lieutenant(ctx)),
              to: outpostElement
            }
          }
        ]
      },
      {
        id: 2,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        // the pass gives Kaleos the initiative
        solveCondition(ctx) {
          return ctx.game.turnSystem.initiativePlayer.equals(
            ctx.game.playerSystem.player2
          );
        },
        validateInput(input) {
          return validatePassing(input);
        },
        textBoxes: [
          {
            text: 'My 2 <b>INFLUENCE</b> counts on the Outpost now. Scoring <b>EXHAUSTS</b> me for the turn.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await waitFor(500);
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.influence(
                  ctx.game.playerSystem.player1.id,
                  LEFT
                ).element
              );
            }
          },
          {
            text: 'Kaleos scored too: 2 against 2. Each action hands the <b>INITIATIVE</b> to the other side.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              ctx.client.ui.displayedElements.initiativeIndicator = true;
              await waitFor(800);
              await ctx.opponent.score(
                firstInitiate(ctx).id
              );
            }
          },
          {
            text: 'Nothing left to do, so <b>PASS</b>. When both sides pass in a row, the turn ends.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'element', element: passButtonElement, placement: 'top' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            async onEnter(ctx) {
              ctx.client.ui.displayedElements.passButton = true;
              await waitFor(100);
              highlight(ctx, passButtonElement(ctx));
            }
          }
        ]
      },
      // Turn 2, Kaleos acts first
      {
        id: 3,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return adept(ctx)?.location === CARD_LOCATIONS.BASE;
        },
        validateInput(input, ctx) {
          const card = adept(ctx);
          // it is drawn once Kaleos has opened the turn
          if (!card) return { isValid: false, reason: 'Wait for Kaleos.' };
          return validatePlayingCard(card, input, ctx, getEmptyBaseSpaces(ctx));
        },
        textBoxes: [
          {
            text: 'Kaleos passed too: the turn is over. A tie wins no Victory Point, and influence resets.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            // the box shows once Kaleos has opened the next turn
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              const { player1, player2 } = ctx.game.playerSystem;
              await waitFor(600);
              await ctx.opponent.pass();
              // drawn at the start of the turn: the decks are empty, so nothing else is
              await ctx.script('addCardToHand', {
                playerId: player1.id,
                blueprintId: 'tutorial-windblade-adept'
              });
              await ctx.script('addCardToHand', {
                playerId: player2.id,
                blueprintId: 'tutorial-shrine-keeper'
              });
              await waitFor(1000);
              await ctx.opponent.score(firstInitiate(ctx).id);
            }
          },
          {
            text: 'Who acts first changes every turn. This time Kaleos went first, and scored.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.influence(
                  ctx.game.playerSystem.player2.id,
                  LEFT
                ).element
              );
            }
          },
          {
            text: 'A recruit joins us! <b>PLAY</b> the Windblade Adept: drag it onto our Base, where soldiers enter.',
            speaker: SPEAKERS.lieutenant,
            // on the right: on the left, the box would cover the Base spaces the gesture points to
            anchor: { type: 'card', card: lieutenant, placement: 'right' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, adept(ctx)!),
              to: emptyBaseSpaceElement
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
          return lieutenant(ctx).isExhausted;
        },
        validateInput(input, ctx) {
          return validateScoringWith(
            lieutenant(ctx),
            input,
            SCORE_WITH_LIEUTENANT
          );
        },
        textBoxes: [
          {
            text: 'Then take <i>this</i>!',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              const { player2 } = ctx.game.playerSystem;
              await waitFor(800);
              // not awaited: playing the card waits for its space to be selected
              void ctx.opponent.playCard(firstKeeper(ctx).id);
              await waitFor(500);
              await ctx.opponent.selectSpace(player2.boardSide.base[2].id);
            }
          },
          {
            text: 'A Shrine Keeper: it fights poorly but scores a lot. Match his 2: <b>SCORE</b> with me.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            gesture: {
              from: ctx => minionSpaceElement(ctx, lieutenant(ctx)),
              to: outpostElement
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
          return !!adept(ctx)?.isOnBattlefield;
        },
        validateInput(input, ctx) {
          return validateMovingMinion(adept(ctx)!, input, ctx, LEFT);
        },
        textBoxes: [
          {
            text: 'Reporting for duty! <b>MOVE</b> me to the battlefield, Commander.',
            speaker: SPEAKERS.windbladeAdept,
            anchor: { type: 'card', card: adept, placement: 'top' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              const space =
                ctx.game.playerSystem.player2.boardSide.leftBattlefield.spaces.find(
                  space => space.isEmpty
                )!;
              await ctx.opponent.move(firstKeeper(ctx).id, LEFT, space.index);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, adept(ctx)!),
              to: ctx => suggestedBattlefieldSpaceElement(ctx, LEFT)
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
          return !firstKeeper(ctx).isOnBoard;
        },
        validateInput(input, ctx) {
          if (
            input.type === 'declareAttack' &&
            input.payload.attackerId === adept(ctx)!.id &&
            input.payload.targetId === firstKeeper(ctx).id
          ) {
            return { isValid: true };
          }
          return {
            isValid: false,
            reason: 'Drag the Windblade Adept onto the Shrine Keeper to attack it.'
          };
        },
        textBoxes: [
          {
            text: 'It has spent itself scoring: exhausted, it cannot fight back. <b>ATTACK</b> it with our Adept!',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.score(firstKeeper(ctx).id);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, adept(ctx)!),
              to: ctx => minionSpaceElement(ctx, firstKeeper(ctx))
            }
          }
        ]
      },
      {
        id: 7,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition: hasTurnStarted(3),
        validateInput(input) {
          return validatePassing(input);
        },
        textBoxes: [
          {
            text: 'It fell, but its influence stays until the turn ends: Kaleos leads 6 to 2.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            // Kaleos has nothing left to do
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.pass();
              await waitFor(500);
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.influence(
                  ctx.game.playerSystem.player2.id,
                  LEFT
                ).element
              );
            }
          },
          {
            // sets up the puzzle, where the Keeper must fall before it scores
            text: 'Lesson learned: next time, we strike a Keeper <i>before</i> it scores.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, null);
            }
          },
          {
            text: 'We cannot catch up this turn. Kaleos has passed: <b>PASS</b> too and the turn ends.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'element', element: passButtonElement, placement: 'top' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, passButtonElement(ctx));
            }
          }
        ]
      },
      // Turn 3, the player acts first
      {
        id: 8,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          ctx.client.ui.displayedElements.victoryPoints = true;
        },
        teardown() {},
        solveCondition(ctx) {
          return lieutenant(ctx).isExhausted;
        },
        validateInput(input, ctx) {
          return validateScoringWith(
            lieutenant(ctx),
            input,
            SCORE_WITH_LIEUTENANT
          );
        },
        textBoxes: [
          {
            text: 'Kaleos won that turn, and a <b>VICTORY POINT</b>. Win 2 turns and the Outpost is ours.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await waitFor(500);
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.victoryPoints(
                  ctx.game.playerSystem.player2.id
                ).element
              );
            }
          },
          {
            text: 'We act first this turn. Let us take it back: <b>SCORE</b> with me.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, lieutenant(ctx)),
              to: outpostElement
            }
          }
        ]
      },
      {
        id: 9,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return adept(ctx)!.isExhausted;
        },
        validateInput(input, ctx) {
          return validateScoringWith(
            adept(ctx)!,
            input,
            'Drag the Windblade Adept onto the Outpost to score.'
          );
        },
        textBoxes: [
          {
            text: 'My turn! <b>SCORE</b> with me: our 4 against his 2.',
            speaker: SPEAKERS.windbladeAdept,
            anchor: { type: 'card', card: adept, placement: 'left' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.score(firstInitiate(ctx).id);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, adept(ctx)!),
              to: outpostElement
            }
          }
        ]
      },
      {
        id: 10,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition: hasTurnStarted(4),
        validateInput(input) {
          return validatePassing(input);
        },
        textBoxes: [
          {
            text: '4 against 2, and Kaleos has passed. <b>PASS</b> to end the turn and claim the Victory Point.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'element', element: passButtonElement, placement: 'top' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.pass();
              highlight(ctx, passButtonElement(ctx));
            }
          }
        ]
      },
      // Turn 4, Kaleos acts first: the puzzle, against the tutorial AI
      {
        id: 11,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          ctx.objective.show(
            ctx.retryCount > 0
              ? `${PUZZLE_OBJECTIVE}. Hint: strike the Shrine Keeper before it scores.`
              : PUZZLE_OBJECTIVE
          );
        },
        teardown(ctx) {
          ctx.meta.stopOpponentAi?.();
        },
        // winning the turn gives the second Victory Point, which ends the game
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'One Victory Point each: whoever wins this turn takes the Outpost.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'card', card: lieutenant, placement: 'left' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              const { player1, player2 } = ctx.game.playerSystem;
              await ctx.script('summonMinion', {
                playerId: player2.id,
                blueprintId: 'tutorial-xaan-initiate',
                spaceId: player2.boardSide.base[0].id,
                exhausted: false
              });
              await ctx.script('summonMinion', {
                playerId: player2.id,
                blueprintId: 'tutorial-shrine-keeper',
                spaceId: player2.boardSide.base[1].id,
                exhausted: false
              });
              await ctx.script('addCardToHand', {
                playerId: player1.id,
                blueprintId: 'tutorial-silverguard-knight'
              });
              // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
              ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
                battlefields: [LEFT],
                profiles: {
                  'tutorial-xaan-initiate': TUTORIAL_AI_PROFILES.scorer,
                  'tutorial-shrine-keeper': TUTORIAL_AI_PROFILES.scorer
                },
                playPriority: () => null
              });
              await waitFor(500);
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.victoryPoints(player1.id).element
              );
            }
          },
          {
            text: 'My reinforcements have arrived, Highmane. The Outpost is mine.',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, null);
            }
          },
          {
            // shown right away after a retry
            text: 'A Silverguard Knight joins us. Your call, Commander: win this turn and the Outpost is ours.',
            speaker: SPEAKERS.lieutenant,
            // it stays for the whole turn: in a corner, off the board
            anchor: { type: 'screen', left: '2%', bottom: '8%' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            }
          }
        ]
      }
    ]
  }
};
