import type { MinionCard } from '@game/engine/src/card/entities/minion.entity';
import type { AnyCard } from '@game/engine/src/card/entities/card.entity';
import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { SPEAKERS } from './speakers';
import { waitFor } from '@game/shared';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import {
  cardInHandElement,
  cardOnBoardElement,
  emptyBaseSpaceElement,
  hasRunOutOfTurns,
  hasTurnStarted,
  highlight,
  locationElement,
  minionSpaceElement,
  passButtonElement,
  startGoal,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  validateMovingMinionToBase,
  validatePassing,
  validatePlayingMinionWithTarget,
  onCardInHandRead,
  validatePlayingSpell,
  validateScoringWith
} from '../../tutorial/tutorial-utils';

/**
 * Mission 2: Steel and Shadow, see docs/tutorial-plan.md (Mission 2).
 * Teaches attack and health, strike backs, damage that stays, scoring or staying ready, retreating to the Base,
 * spells, On Enter and reading a card, then ends with a one-turn puzzle and a 2-turn skirmish.
 * Initiative alternates every turn: the player acts first on turns 1, 3 and 5, Kaleos on turns 2 and 4.
 * Victory Points: Kaleos wins turn 1 (the Adept attacked instead of scoring), the player turn 2 (the Knight's influence
 * outlives him), and Kaleos the puzzle turn (his Keeper scores before it starts). At 1 to 2, the skirmish asks for
 * both of its turns.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const PUZZLE_OBJECTIVE = 'Destroy every enemy minion this turn';

// where the Lieutenant speaks from: a corner, off the board
const LIEUTENANT_CORNER = { type: 'screen', left: '2%', bottom: '8%' } as const;

// cards are looked up again every time: after a retry, the cards of the previous game are stale.
// The nth copy of a card, wherever it is, counting from 0 in the order the copies were created
const nthCardOf = <T extends AnyCard = MinionCard>(
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string,
  n = 0
) =>
  ctx.game.cardSystem.cards.filter(
    card =>
      card.blueprintId === blueprintId &&
      card.player.equals(ctx.game.playerSystem[player])
  )[n] as T | undefined;

// the Adept of the opening, wounded on turn 1. The puzzle brings a second one
const adept = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-windblade-adept')!;

const knight = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-silverguard-knight')!;

const firstTrueStrike = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player1', 'tutorial-true-strike')!;

// drawn on turn 3, once Kaleos has ended turn 2
const templar = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-sunstone-templar');

const templarInHandElement = (ctx: TutorialContext) => {
  const card = templar(ctx);
  return card ? cardInHandElement(ctx, card) : null;
};

// the Sentry of the opening. The puzzle brings a second one
const firstSentry = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player2', 'tutorial-xaan-sentry')!;

// the Executioner of turn 2. The puzzle brings a second one
const firstExecutioner = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player2', 'tutorial-executioner')!;

const keeper = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player2', 'tutorial-shrine-keeper')!;

const outpostElement = (ctx: TutorialContext) => locationElement(ctx, LEFT);

const hpElement = (ctx: TutorialContext, card: AnyCard) =>
  ctx.client.ui.DOMSelectors.cardHp(card.id).element;

const influenceElement = (
  ctx: TutorialContext,
  player: 'player1' | 'player2'
) =>
  ctx.client.ui.DOMSelectors.influence(ctx.game.playerSystem[player].id, LEFT)
    .element;

const enemySpaceId = (ctx: TutorialContext, index: number) =>
  ctx.game.playerSystem.player2.boardSide.leftBattlefield.spaces[index].id;

const playerSpaceId = (ctx: TutorialContext, index: number) =>
  ctx.game.playerSystem.player1.boardSide.leftBattlefield.spaces[index].id;

const emptyEnemyBattlefieldIndex = (ctx: TutorialContext) =>
  ctx.game.playerSystem.player2.boardSide.leftBattlefield.spaces.find(
    space => space.isEmpty
  )!.index;

// step conditions are checked after each input: this one is true right after the player passes
const hasPlayerPassed = (ctx: TutorialContext) => {
  const lastInput = ctx.game.inputSystem.serialize().at(-1);
  return (
    lastInput?.type === 'pass' &&
    lastInput.payload.playerId === ctx.game.playerSystem.player1.id
  );
};

const isKaleosActing = (ctx: TutorialContext) =>
  ctx.game.turnSystem.initiativePlayer.equals(ctx.game.playerSystem.player2);

const skirmishObjective = (ctx: TutorialContext) => {
  const missing =
    ctx.game.config.VICTORY_POINTS_TO_WIN -
    ctx.game.playerSystem.player1.victoryPoints;
  const objective =
    missing === 1
      ? 'Win 1 more Victory Point'
      : `Win ${missing} more Victory Points`;
  return ctx.retryCount > 0
    ? `${objective}. Hint: strike the Shrine Keepers before they score, they cannot hit back.`
    : objective;
};

export const steelAndShadowTutorial: TutorialMission = {
  id: 'steel-and-shadow',
  name: 'Mission 2: Steel and Shadow',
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
          VICTORY_POINTS_TO_WIN: 3,
          MAX_TURNS: 5,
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

          const { player1, player2 } = ctx.game.playerSystem;
          await ctx.script('summonMinion', {
            playerId: player1.id,
            blueprintId: 'tutorial-windblade-adept',
            spaceId: playerSpaceId(ctx, 1),
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player2.id,
            blueprintId: 'tutorial-xaan-sentry',
            spaceId: enemySpaceId(ctx, 1),
            exhausted: false
          });
        },
        teardown() {},
        solveCondition(ctx) {
          return adept(ctx).isExhausted;
        },
        validateInput(input, ctx) {
          if (
            input.type === 'declareAttack' &&
            input.payload.attackerId === adept(ctx).id &&
            input.payload.targetId === firstSentry(ctx).id
          ) {
            return { isValid: true };
          }
          return {
            isValid: false,
            reason:
              'Drag the Windblade Adept onto the Xaan Sentry to attack it.'
          };
        },
        textBoxes: [
          {
            text: 'Steel against shadow, Highmane. Let us see who bleeds first.',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true
          },
          {
            text: 'That Sentry is ready, Commander: it <i>will</i> strike back. <b>ATTACK</b> it anyway.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => minionSpaceElement(ctx, adept(ctx)),
              to: ctx => minionSpaceElement(ctx, firstSentry(ctx))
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
        solveCondition: hasPlayerPassed,
        validateInput(input) {
          return validatePassing(input, 'Nothing left to do: pass.');
        },
        textBoxes: [
          {
            text: "Each hit deals the attacker's <b>ATTACK</b> as damage. We dealt 2: the Sentry has 1 <b>HEALTH</b> left.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await waitFor(800);
              highlight(ctx, hpElement(ctx, firstSentry(ctx)));
            }
          },
          {
            text: 'And it struck back for 2! A ready soldier always strikes back, even when the blow kills it.',
            speaker: SPEAKERS.windbladeAdept,
            anchor: { type: 'card', card: adept, placement: 'left' },
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, hpElement(ctx, adept(ctx)));
            }
          },
          {
            text: 'Attacking <b>EXHAUSTS</b> a soldier: our Adept cannot score this turn. Kaleos can.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              await waitFor(800);
              await ctx.opponent.score(firstSentry(ctx).id);
              await waitFor(500);
              highlight(ctx, influenceElement(ctx, 'player2'));
            }
          },
          {
            text: 'Fight or score: every soldier makes that choice. Nothing left to do, so <b>PASS</b>.',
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
      // Turn 2, Kaleos acts first
      {
        id: 2,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return knight(ctx)?.isExhausted ?? false;
        },
        validateInput(input, ctx) {
          // it arrives once Kaleos has ended the turn
          const card = knight(ctx);
          if (!card) return { isValid: false, reason: 'Wait for Kaleos.' };
          return validateScoringWith(
            card,
            input,
            'Drag the Silverguard Knight onto the Outpost to score.'
          );
        },
        textBoxes: [
          {
            text: 'My blades find the weary…',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true,
            // the box shows once Kaleos has ended the turn and played his Executioner:
            // the next boxes need the cards handed out here
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              const { player1, player2 } = ctx.game.playerSystem;
              await waitFor(600);
              await ctx.opponent.pass();
              // the turn has ended: the decks are empty, so the steps hand out the cards
              await ctx.script('summonMinion', {
                playerId: player1.id,
                blueprintId: 'tutorial-silverguard-knight',
                spaceId: playerSpaceId(ctx, 0),
                exhausted: false
              });
              await ctx.script('addCardToHand', {
                playerId: player1.id,
                blueprintId: 'tutorial-true-strike'
              });
              await ctx.script('addCardToHand', {
                playerId: player2.id,
                blueprintId: 'tutorial-executioner'
              });
              await waitFor(1000);
              // not awaited: playing the card waits for its space to be selected
              void ctx.opponent.playCard(firstExecutioner(ctx).id);
              await waitFor(500);
              await ctx.opponent.selectSpace(player2.boardSide.base[2].id);
            }
          },
          {
            text: "Kaleos took last turn, and a <b>VICTORY POINT</b>. And mind our Adept: wounds don't heal between turns.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, hpElement(ctx, adept(ctx)));
            }
          },
          {
            text: 'Reinforcements, Commander! Let me <b>SCORE</b> for us.',
            speaker: SPEAKERS.silverguardKnight,
            anchor: { type: 'card', card: knight, placement: 'left' },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, knight(ctx)),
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
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return adept(ctx).location === CARD_LOCATIONS.BASE;
        },
        validateInput(input, ctx) {
          return validateMovingMinionToBase(adept(ctx), input, ctx);
        },
        textBoxes: [
          {
            text: 'Their Executioner steps onto the battlefield.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.move(
                firstExecutioner(ctx).id,
                LEFT,
                emptyEnemyBattlefieldIndex(ctx)
              );
            }
          },
          {
            text: 'But our Adept is ready. <b>MOVE</b> it back to the Base: enemies cannot attack it there.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => minionSpaceElement(ctx, adept(ctx)),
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
          return !firstExecutioner(ctx).isOnBoard;
        },
        validateInput(input, ctx) {
          return validatePlayingSpell(firstTrueStrike(ctx), input, ctx, [
            firstExecutioner(ctx)
          ]);
        },
        textBoxes: [
          {
            text: 'It hunts the weary: exhausted from scoring, the Knight could not strike back. But his 3 influence still counts.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.attack(
                firstExecutioner(ctx).id,
                knight(ctx).id
              );
              await waitFor(800);
              highlight(ctx, influenceElement(ctx, 'player1'));
            }
          },
          {
            text: 'Now avenge him. A <b>SPELL</b> acts at once: drag True Strike onto the Executioner.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, firstTrueStrike(ctx)),
              to: ctx => cardOnBoardElement(ctx, firstExecutioner(ctx))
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
        solveCondition: hasPlayerPassed,
        validateInput(input) {
          return validatePassing(input);
        },
        textBoxes: [
          {
            text: 'Their Sentry scored, but we lead 3 to 1 and Kaleos has nothing left. <b>PASS</b> to take the turn.',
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
              await ctx.opponent.score(firstSentry(ctx).id);
              highlight(ctx, passButtonElement(ctx));
            }
          }
        ]
      },
      // Turn 3, the player acts first
      {
        id: 6,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown(ctx) {
          ctx.meta.stopWaitingForRead?.();
        },
        // reading a card is no input: the hover listener of the second box completes the step
        solveCondition: () => false,
        validateInput() {
          return {
            isValid: false,
            reason: 'Hover the Sunstone Templar to read what it does.'
          };
        },
        textBoxes: [
          {
            text: 'One Victory Point each, Highmane. Now meet my reserves.',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              const { player1, player2 } = ctx.game.playerSystem;
              await waitFor(600);
              await ctx.opponent.pass();
              await ctx.script('addCardToHand', {
                playerId: player1.id,
                blueprintId: 'tutorial-sunstone-templar'
              });
              await ctx.script('summonMinion', {
                playerId: player2.id,
                blueprintId: 'tutorial-shrine-keeper',
                spaceId: enemySpaceId(ctx, 0),
                exhausted: false
              });
              await ctx.script('summonMinion', {
                playerId: player2.id,
                blueprintId: 'tutorial-executioner',
                spaceId: enemySpaceId(ctx, 2),
                exhausted: false
              });
            }
          },
          {
            text: 'A Sunstone Templar joins us. <b>HOVER</b> it to read what it does.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, templarInHandElement(ctx));
              ctx.meta.stopWaitingForRead = onCardInHandRead(
                ctx,
                templar,
                () => {
                  void ctx.next();
                }
              );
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
        solveCondition(ctx) {
          return !firstSentry(ctx).isOnBoard;
        },
        validateInput(input, ctx) {
          return validatePlayingMinionWithTarget(templar(ctx)!, input, ctx, [
            firstSentry(ctx)
          ]);
        },
        textBoxes: [
          {
            text: 'Its <b>ON ENTER</b> can finish that wounded Sentry. <b>PLAY</b> the Templar, then pick the Sentry.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: templarInHandElement,
              to: emptyBaseSpaceElement
            }
          }
        ]
      },
      // the puzzle, against the tutorial AI
      {
        id: 8,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          ctx.objective.show(
            ctx.retryCount > 0
              ? `${PUZZLE_OBJECTIVE}. Hint: don't score, and bring back the Adept from the Base.`
              : PUZZLE_OBJECTIVE
          );
        },
        teardown(ctx) {
          ctx.meta.stopOpponentAi?.();
        },
        solveCondition(ctx) {
          return ctx.game.playerSystem.player2.minions.length === 0;
        },
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'Another Sentry takes its place. And my Keeper holds the Outpost.',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              const { player1, player2 } = ctx.game.playerSystem;
              await waitFor(800);
              await ctx.opponent.score(keeper(ctx).id);
              await ctx.script('summonMinion', {
                playerId: player2.id,
                blueprintId: 'tutorial-xaan-sentry',
                spaceId: enemySpaceId(ctx, 1),
                exhausted: false
              });
              await ctx.script('summonMinion', {
                playerId: player1.id,
                blueprintId: 'tutorial-windblade-adept',
                spaceId: playerSpaceId(ctx, 1),
                exhausted: false
              });
              await ctx.script('addCardToHand', {
                playerId: player1.id,
                blueprintId: 'tutorial-true-strike'
              });
              // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
              ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
                battlefields: [LEFT],
                profiles: {
                  'tutorial-executioner': TUTORIAL_AI_PROFILES.hunter,
                  'tutorial-xaan-sentry': TUTORIAL_AI_PROFILES.hunter,
                  'tutorial-shrine-keeper': TUTORIAL_AI_PROFILES.scorer
                },
                playPriority: () => null
              });
            }
          },
          {
            // shown right away after a retry
            text: 'Another Adept and a True Strike reach us. Every enemy must fall this turn: strike the exhausted ones first, they cannot hit back. And count every soldier, even those resting in the Base.',
            speaker: SPEAKERS.lieutenant,
            // it stays for the whole turn: in a corner, off the board
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      },
      {
        id: 9,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          ctx.objective.hide();
        },
        teardown() {},
        solveCondition: hasTurnStarted(4),
        validateInput(input) {
          return validatePassing(input);
        },
        textBoxes: [
          {
            text: "His line is broken! The Keeper's influence still wins him this turn: <b>PASS</b>, and we strike back next turn.",
            speaker: SPEAKERS.lieutenant,
            anchor: {
              type: 'element',
              element: passButtonElement,
              placement: 'top'
            },
            canManuallyAdvance: false,
            advanceCondition: () => false,
            async onEnter(ctx) {
              if (isKaleosActing(ctx)) {
                await waitFor(800);
                await ctx.opponent.pass();
              }
              highlight(ctx, passButtonElement(ctx));
            }
          }
        ]
      },
      // Turns 4 and 5: the skirmish, against the tutorial AI
      {
        id: 10,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          ctx.objective.show(skirmishObjective(ctx));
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
            text: 'Two turns left, Highmane. Take them both, if you can.',
            speaker: SPEAKERS.kaleos,
            anchor: { type: 'screen', right: '22%', top: '35%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              const { player1, player2 } = ctx.game.playerSystem;
              await ctx.script('addCardToHand', {
                playerId: player2.id,
                blueprintId: 'tutorial-executioner'
              });
              await ctx.script('addCardToHand', {
                playerId: player2.id,
                blueprintId: 'tutorial-shrine-keeper'
              });
              await ctx.script('addCardToHand', {
                playerId: player2.id,
                blueprintId: 'tutorial-shrine-keeper'
              });
              await ctx.script('addCardToHand', {
                playerId: player1.id,
                blueprintId: 'tutorial-silverguard-knight'
              });
              await ctx.script('addCardToHand', {
                playerId: player1.id,
                blueprintId: 'tutorial-windblade-adept'
              });
              // drawn at the start of turn 5
              await ctx.script('addCardToDeck', {
                playerId: player2.id,
                blueprintId: 'tutorial-xaan-initiate',
                position: 'top'
              });
              await ctx.script('addCardToDeck', {
                playerId: player1.id,
                blueprintId: 'tutorial-windblade-adept',
                position: 'top'
              });
              ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
                battlefields: [LEFT],
                profiles: {
                  'tutorial-executioner': TUTORIAL_AI_PROFILES.hunter,
                  'tutorial-shrine-keeper': TUTORIAL_AI_PROFILES.scorer,
                  'tutorial-xaan-initiate': TUTORIAL_AI_PROFILES.skirmisher
                }
              });
            }
          },
          {
            // shown right away after a retry
            text: 'Their Executioner hunts exhausted soldiers. Score when it cannot reach them, or strike it down first.',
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
