import type { AnyCard } from '@game/engine/src/card/entities/card.entity';
import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_ABOVE_DECK, SPEAKERS } from './speakers';
import { waitFor } from '@game/shared';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import {
  cardInHandElement,
  emptyBaseSpaceElement,
  getEmptyBaseSpaces,
  goToNextStepOnCardChoice,
  hasRunOutOfTurns,
  hasTurnStarted,
  highlight,
  locationElement,
  makeOpponentPassUntilNextTurn,
  minionSpaceElement,
  nthCardOf,
  passButtonElement,
  startGoal,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  cardOnBoardElement,
  validatePassing,
  validatePlayingCard,
  validatePlayingSpell,
  validateReplacing,
  validateScoringWith,
  emptyEnemyBattlefieldIndex,
  enemySpaceId,
  playerSpaceId,
  skirmishObjective
} from '../../tutorial/tutorial-utils';

/**
 * Mission 3: Supply Lines, see docs/tutorial-plan.md (Mission 3).
 * Teaches mana and Supply, the mana snapshot, Off-faction, unspent mana being lost, the per-turn replace,
 * drawing up to 5 and the Reserve, then ends with a 3-turn skirmish where the Reserve pays for the Colossus.
 * The player's Deck Faction is Lyonar, so the Xaan Deserter is Off-faction. Both decks are unshuffled:
 * the draws below come from their order.
 * Initiative alternates every turn: the player acts first on turns 1, 3 and 5, Kaleos on turns 2 and 4.
 * Victory Points: the player wins turn 1 (the Knight's 3 influence against the dead Initiate's 2), Kaleos turn 2
 * (the player only spends mana that turn). At 1 to 1, the skirmish asks for 2 of its 3 turns.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

// where the Lieutenant speaks from: off the board, above our deck
const LIEUTENANT_CORNER = LIEUTENANT_ABOVE_DECK;

const COLOSSUS_HINT = 'The Colossus needs 12 mana.';

// cards are looked up again every time: after a retry, the cards of the previous game are stale.
// Deck cards are created in deck order, so the first copy of a card is the first one in the deck
const adept = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-windblade-adept')!;

const deserter = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-xaan-deserter')!;

const trueStrike = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player1', 'tutorial-true-strike')!;

const ballista = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player1', 'tutorial-sunforge-ballista')!;

const quartermaster = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-quartermaster')!;

const colossus = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-sunforge-colossus')!;

// the Knight of the opening, summoned on the battlefield. The deck holds other Knights
const startingKnight = (ctx: TutorialContext) =>
  ctx.game.playerSystem.player1.minionsInLeftBattlefield.find(
    minion => minion.blueprintId === 'tutorial-silverguard-knight'
  )!;

// the Initiate of the opening, summoned on the battlefield. The deck holds other Initiates
const startingInitiate = (ctx: TutorialContext) =>
  ctx.game.playerSystem.player2.minionsInLeftBattlefield.find(
    minion => minion.blueprintId === 'tutorial-xaan-initiate'
  );

const firstWarden = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player2', 'tutorial-kaleos-warden')!;

// the Keeper of his opening hand, played on turn 2: it moves in early in the skirmish
const firstKeeper = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player2', 'tutorial-shrine-keeper')!;

const handElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.hand(ctx.game.playerSystem.player1.id).element;

const manaElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.currentMana(ctx.game.playerSystem.player1.id)
    .element;

const reserveElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.reserveZone(ctx.game.playerSystem.player1.id)
    .element;

const outpostElement = (ctx: TutorialContext) => locationElement(ctx, LEFT);

const emptyEnemyBaseSpaceId = (ctx: TutorialContext) =>
  ctx.game.playerSystem.player2.boardSide.base.find(space => space.isEmpty)!.id;

const validateReplacingBallista = (
  input: SerializedInput,
  ctx: TutorialContext
) =>
  validateReplacing(
    input,
    ctx,
    [ballista(ctx)],
    'Replace the Sunforge Ballista.'
  );

// a card in hand to the Base, any empty space
const validatePlayingToBase = (
  card: AnyCard,
  input: SerializedInput,
  ctx: TutorialContext
) => validatePlayingCard(card, input, ctx, getEmptyBaseSpaces(ctx));

// Kaleos plays a minion from his hand to his Base
const kaleosPlaysToBase = async (ctx: TutorialContext, card: AnyCard) => {
  // not awaited: playing the card waits for its space to be selected
  void ctx.opponent.playCard(card.id);
  await waitFor(500);
  await ctx.opponent.selectSpace(emptyEnemyBaseSpaceId(ctx));
};

// the inputs of playing cards from hand, with their positions and targets
const CARD_PLAY_INPUTS: SerializedInput['type'][] = [
  'declarePlayCard',
  'selectSpaceOnBoard',
  'commitSpaceSelection',
  'selectCardOnBoard',
  'commitCardSelection',
  'cancelInteraction',
  'cancelPlayingCard'
];

export const supplyLinesTutorial: TutorialMission = {
  id: 'supply-lines',
  name: 'Mission 3: Supply Lines',
  location: 'windcliffe-stronghold',
  tagline:
    'Kaleos burns your supply lines. Master your mana before your army runs dry.',
  nextMission: 'two-fronts',
  options: {
    gameOptions: {
      players: [
        {
          id: 'p1',
          name: 'Argeon Highmane',
          deck: {
            // a Lyonar army: the Xaan Deserter is Off-faction
            factionId: FACTION_IDS.LYONAR,
            cards: makeTutorialDeck([
              ['tutorial-silverguard-outpost', 1],
              // turn 1: 9 mana, the Deserter gives 1 less Supply
              ['tutorial-windblade-adept', 1],
              ['tutorial-xaan-deserter', 1],
              ['tutorial-true-strike', 1],
              ['tutorial-sunstone-templar', 1],
              ['tutorial-sunforge-ballista', 1],
              // turn 2, after replacing the Ballista: the Templar and 4 new cards, 10 mana
              ['tutorial-quartermaster', 1],
              ['tutorial-sunforge-colossus', 1],
              ['tutorial-silverguard-knight', 1],
              ['tutorial-windblade-adept', 1],
              // Reserved by the Quartermaster on turn 2
              ['tutorial-true-strike', 1],
              // the skirmish
              ['tutorial-quartermaster', 1],
              ['tutorial-windblade-adept', 1],
              ['tutorial-silverguard-knight', 1],
              ['tutorial-sunstone-templar', 1],
              ['tutorial-true-strike', 1],
              ['tutorial-windblade-adept', 1],
              ['tutorial-silverguard-knight', 1],
              ['tutorial-quartermaster', 1],
              ['tutorial-windblade-adept', 1],
              ['tutorial-sunstone-templar', 1]
            ])
          }
        },
        {
          id: 'p2',
          name: 'Kaleos Xaan',
          deck: {
            cards: makeTutorialDeck([
              ['tutorial-silverguard-outpost', 1],
              // his opening hand: a Warden on turn 1, the Keeper on turn 2
              ['tutorial-kaleos-warden', 1],
              ['tutorial-kaleos-warden', 1],
              ['tutorial-shrine-keeper', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-shrine-keeper', 1],
              // the skirmish: his 2 Wardens hold the battlefield, the third space is for whoever comes next.
              // No Executioners: each exhausted minion they killed would make room for another of the player's to score
              ['tutorial-xaan-initiate', 1],
              ['tutorial-shrine-keeper', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-shrine-keeper', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-shrine-keeper', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-shrine-keeper', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-shrine-keeper', 1]
            ])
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
          VICTORY_POINTS_TO_WIN: 3,
          MAX_TURNS: 5,
          SHOULD_PAY_MANA: true
        }
      }
    },
    boardType: 'single',
    meta: {},
    steps: [
      // Turn 1, the player acts first, with 9 mana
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
          displayedElements.battleLog = false;

          const { player1, player2 } = ctx.game.playerSystem;
          await ctx.script('summonMinion', {
            playerId: player1.id,
            blueprintId: 'tutorial-silverguard-knight',
            spaceId: playerSpaceId(ctx, 1),
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player2.id,
            blueprintId: 'tutorial-xaan-initiate',
            spaceId: enemySpaceId(ctx, 1),
            exhausted: false
          });
        },
        teardown() {},
        solveCondition(ctx) {
          return adept(ctx).isOnBoard;
        },
        validateInput(input, ctx) {
          return validatePlayingToBase(adept(ctx), input, ctx);
        },
        textBoxes: [
          {
            text: 'We meet again, Argeon. Let us see who will come up ahead this time.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            text: "From now on, soldiers cost <b>MANA</b>. Add up the <b>SUPPLY</b> under the cost of each card in hand: that is this turn's mana.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, handElement(ctx));
            }
          },
          {
            text: 'That makes 9 mana. <b>PLAY</b> the Windblade Adept: it costs 3.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, manaElement(ctx));
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, adept(ctx)),
              to: emptyBaseSpaceElement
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
          return deserter(ctx).isOnBoard;
        },
        validateInput(input, ctx) {
          return validatePlayingToBase(deserter(ctx), input, ctx);
        },
        textBoxes: [
          {
            text: 'Mana went down by 3. The Adept left our hand, but its Supply still counts: mana is set once, when the turn starts.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              await waitFor(800);
              await ctx.opponent.score(startingInitiate(ctx)!.id);
              highlight(ctx, manaElement(ctx));
            }
          },
          {
            text: 'What is this? A Xaan blade in Lyonar ranks? Traitor!',
            speaker: SPEAKERS.kaleos,
            anchor: {
              type: 'element',
              element: ctx => cardInHandElement(ctx, deserter(ctx)),
              placement: 'top'
            },
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, cardInHandElement(ctx, deserter(ctx)));
            }
          },
          {
            text: 'He is no Lyonar: an <b>OFF-FACTION</b> card gives <b>1 less SUPPLY</b>. But he fights well: <b>PLAY</b> him.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => cardInHandElement(ctx, deserter(ctx)),
              to: emptyBaseSpaceElement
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
        solveCondition(ctx) {
          return !startingInitiate(ctx);
        },
        validateInput(input, ctx) {
          return validatePlayingSpell(trueStrike(ctx), input, ctx, [
            startingInitiate(ctx)!
          ]);
        },
        textBoxes: [
          {
            text: 'Then meet my Wardens. They do not tire, and they do not fall.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              highlight(ctx, null);
              await waitFor(800);
              await kaleosPlaysToBase(ctx, firstWarden(ctx));
            }
          },
          {
            text: 'That Initiate has scored and is spent. Finish it: drag <b>True Strike</b> onto it.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => cardInHandElement(ctx, trueStrike(ctx)),
              to: ctx => {
                const initiate = startingInitiate(ctx);
                return initiate ? cardOnBoardElement(ctx, initiate) : null;
              }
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
          return startingKnight(ctx).isExhausted;
        },
        validateInput(input, ctx) {
          return validateScoringWith(
            startingKnight(ctx),
            input,
            'Drag the Silverguard Knight onto the Outpost to score.'
          );
        },
        textBoxes: [
          {
            text: 'Its 2 influence stays, but our Knight brings 3. <b>SCORE</b> with him.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.move(
                firstWarden(ctx).id,
                LEFT,
                emptyEnemyBattlefieldIndex(ctx)
              );
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, startingKnight(ctx)),
              to: outpostElement
            }
          }
        ]
      },
      {
        id: 4,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          // passing ends the turn, and the next one starts with the per-turn replace
          goToNextStepOnCardChoice(ctx);
        },
        teardown() {},
        solveCondition: () => false,
        validateInput(input, ctx) {
          // the replace can come before the next step starts
          if (input.type === 'chooseCards') {
            return validateReplacingBallista(input, ctx);
          }
          return validatePassing(input);
        },
        textBoxes: [
          {
            text: 'We still have 2 mana, and the Templar costs 3. Nothing left to buy: <b>PASS</b>.',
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
              highlight(ctx, null);
              await waitFor(800);
              await ctx.opponent.pass();
              highlight(ctx, manaElement(ctx));
            }
          }
        ]
      },
      // Turn 2, Kaleos acts first. It starts with the per-turn replace
      {
        id: 5,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition: hasTurnStarted(2),
        validateInput(input, ctx) {
          return validateReplacingBallista(input, ctx);
        },
        textBoxes: [
          {
            text: 'Each turn, up to 2 cards may go under the deck. The Ballista costs 15, too much for us: <b>REPLACE</b> it.',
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
        id: 6,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        // the Quartermaster is on the board before his On Enter has Reserved the card: wait for both
        solveCondition(ctx) {
          return (
            quartermaster(ctx).isOnBoard &&
            ctx.game.playerSystem.player1.cardManager.reserve.size > 0
          );
        },
        validateInput(input, ctx) {
          return validatePlayingToBase(quartermaster(ctx), input, ctx);
        },
        textBoxes: [
          {
            text: 'We drew back up to 5 cards: 10 mana. The 2 we did not spend are gone: unspent mana is lost when the turn ends.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await ctx.opponent.score(firstWarden(ctx).id);
              highlight(ctx, manaElement(ctx));
            }
          },
          {
            text: 'Our Quartermaster can find more. <b>PLAY</b> him.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, quartermaster(ctx)),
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
          // Kaleos has done what he came for this turn
          makeOpponentPassUntilNextTurn(ctx);
          // the next turn starts with the per-turn replace, where the skirmish starts
          goToNextStepOnCardChoice(ctx);
        },
        teardown() {},
        solveCondition: () => false,
        validateInput(input) {
          if (
            CARD_PLAY_INPUTS.includes(input.type) ||
            input.type === 'pass' ||
            input.type === 'chooseCards'
          ) {
            return { isValid: true };
          }
          return {
            isValid: false,
            reason: 'Hold back this turn, Commander: play cards, then pass.'
          };
        },
        textBoxes: [
          {
            text: 'His <b>ON ENTER</b> put the top card of our deck in our <b>RESERVE</b>, face down. Kaleos only sees how many we have.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(800);
              await kaleosPlaysToBase(ctx, firstKeeper(ctx));
              await waitFor(500);
              highlight(ctx, reserveElement(ctx));
            }
          },
          {
            text: 'Next turn it joins our hand: 6 cards, 12 mana. Just what our Sunforge Colossus costs.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, cardInHandElement(ctx, colossus(ctx)));
            }
          },
          {
            text: 'We hold back this turn. Spend the rest of our mana on reinforcements, then <b>PASS</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              // free play: nothing dims the board
              highlight(ctx, null);
            }
          }
        ]
      },
      // Turns 3 to 5: the skirmish, against the tutorial AI. It starts with the replace of turn 3
      {
        id: 8,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          highlight(ctx, null);
          startGoal(ctx);
          ctx.objective.show(skirmishObjective(ctx, COLOSSUS_HINT));
        },
        teardown(ctx) {
          ctx.meta.stopOpponentAi?.();
        },
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx, 3),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'Three turns left, Argeon.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
              ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
                battlefields: [LEFT],
                profiles: {
                  'tutorial-kaleos-warden': TUTORIAL_AI_PROFILES.scorer,
                  'tutorial-shrine-keeper': TUTORIAL_AI_PROFILES.scorer,
                  'tutorial-xaan-initiate': TUTORIAL_AI_PROFILES.skirmisher
                }
              });
            }
          },
          {
            // shown right away after a retry
            text: 'His Wardens hold firm, but our Colossus could tip the scales. Mind what you replace, Commander.',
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
