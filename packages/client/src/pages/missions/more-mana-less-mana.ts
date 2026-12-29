import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_CORNER, SPEAKERS } from './speakers';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import type {
  TutorialContext,
  TutorialStepValidationResult
} from '@game/engine/src/tutorial/v2/tutorial';
import {
  cardInHandElement,
  emptyBaseSpaceElement,
  enemySpaceId,
  getCardChoicesOfPlayer1,
  getEmptyBaseSpaces,
  getUndoneFailure,
  goToNextStepOnCardChoice,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  hasTurnStarted,
  highlight,
  highlightOnceThere,
  nthCardOf,
  startGoal,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  validatePlayingCard,
  watchPasses
} from '../../tutorial/tutorial-utils';

/**
 * Mission 3: More Mana, Less Mana, see docs/tutorial-rework.md (Mission 3).
 * Two exercises, each a game of its own.
 * 3A, one turn: two Off-faction cards leave the player with 8 mana, and are what wins the turn. Only the three
 * cheapest minions bring enough influence, against the 4 that Kaleos scores.
 * 3B, the end of a lost turn then the next one: with 3 mana left, the Quartermaster costs as much as the Lancer, and
 * gives 12 mana next turn instead of 10. Kaleos's three Initiates score 6 then. Argeon and the Cavalier, played
 * together, score 8; without the Reserve, only one of them can be played, for 6 at most.
 * Both decks are unshuffled, in an order that was tuned with the tutorial AI.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const DESERTER = 'tutorial-songhai-deserter';
const QUARTERMASTER = 'tutorial-quartermaster';
const ARGEON = 'tutorial-argeon-highmane';
const CAVALIER = 'tutorial-outpost-cavalier';
const LANCER = 'tutorial-outpost-lancer';
const CAPTAIN = 'tutorial-outpost-captain';
const CHAMPION = 'tutorial-outpost-champion';
const GUARD = 'tutorial-outpost-guard';
const INITIATE = 'tutorial-xaan-initiate';
const WATCHER = 'tutorial-xaan-watcher';
const RAIDER = 'tutorial-xaan-raider';
const GUARDIAN = 'tutorial-xaan-guardian';
const BLADE = 'tutorial-xaan-blade';

/** The end of the first turn of 3B: what the player can still spend, and what both have scored. */
const MANA_LEFT = 3;
const KALEOS_INFLUENCE = 6;
const PLAYER_INFLUENCE = 2;
/**
 * The decks of 3B once the turn has started. Both have already played a card: with nothing more to draw, they start
 * the game with 4 cards in hand. The first one is Reserved, the next ones are the draws of the next turn.
 */
const DECKS = {
  player1: [CAPTAIN, GUARD, CHAMPION, GUARD, CAPTAIN, GUARD],
  player2: [RAIDER, WATCHER, BLADE, GUARDIAN]
};

// cards are looked up again every time: after a retry, the cards of the previous game are stale
const quartermaster = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', QUARTERMASTER)!;

const player = (ctx: TutorialContext) => ctx.game.playerSystem.player1;

// a Deserter in the first exercise. In the second one, the Reserve joins the hand after everything else
const lastCardInHandElement = (ctx: TutorialContext) => {
  const card = player(ctx).cardManager.hand.at(-1);
  return card ? cardInHandElement(ctx, card) : null;
};

const handElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.hand(player(ctx).id).element;

const reserveElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.reserveZone(player(ctx).id).element;

const showManaAndReserve = (ctx: TutorialContext) => {
  const { displayedElements } = ctx.client.ui;
  displayedElements.reserveZone = true;
  displayedElements.mana = true;
  displayedElements.playerLevel = false;
  displayedElements.battleLog = false;
};

const startKaleos = (ctx: TutorialContext) => {
  // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
  ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
    battlefields: [LEFT],
    profiles: {
      [INITIATE]: TUTORIAL_AI_PROFILES.scorer,
      [BLADE]: TUTORIAL_AI_PROFILES.stalker
    }
  });
};

const stopKaleos = (ctx: TutorialContext) => {
  ctx.meta.stopOpponentAi?.();
};

/** The cards that the next turn is about can't be put back. */
const validateKeepingBigTurn = (
  input: SerializedInput,
  ctx: TutorialContext
): TutorialStepValidationResult => {
  const reason = 'Keep Argeon and the Cavalier: this turn is for them.';
  if (input.type !== 'chooseCards') return { isValid: false, reason };
  const choices = getCardChoicesOfPlayer1(ctx);
  const isKept = input.payload.indices.every(
    index => ![ARGEON, CAVALIER].includes(choices[index]?.blueprintId)
  );
  return isKept ? { isValid: true } : { isValid: false, reason };
};

export const moreManaLessManaTutorial: TutorialMission = {
  // the id is what players' progress is saved under
  id: 'supply-lines',
  name: 'Mission 3: More Mana, Less Mana',
  location: 'tideworn-harbor',
  tagline: 'Some cards cost you mana, others prepare a bigger turn.',
  nextMission: 'two-fronts',
  options: {
    gameOptions: {
      players: [
        {
          id: 'p1',
          name: 'Argeon Highmane',
          deck: {
            factionId: FACTION_IDS.LYONAR,
            cards: makeTutorialDeck([
              ['tutorial-silverguard-outpost', 1],
              [CAPTAIN, 1],
              [DESERTER, 1],
              [LANCER, 1],
              [CHAMPION, 1],
              // the last one: on a phone, the others have their emblem under the next card
              [DESERTER, 1]
            ])
          }
        },
        {
          id: 'p2',
          name: 'Kaleos Xaan',
          deck: {
            factionId: FACTION_IDS.SONGHAI,
            cards: makeTutorialDeck([
              ['tutorial-silverguard-outpost', 1],
              [GUARDIAN, 1],
              [BLADE, 1],
              [WATCHER, 1],
              [RAIDER, 1],
              [INITIATE, 1]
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
          START_OF_GAME_MULLIGANED_CARDS: 0,
          // the exercise is over with the turn: nothing is asked before the next one
          CARDS_MULLIGANED_PER_TURN: 0,
          CARD_DRAW_MODE: 'fixed',
          CARDS_DRAWN_PER_TURN: 0
        }
      }
    },
    boardType: 'single',
    meta: {},
    steps: [
      // 3A. Off-faction
      {
        id: 0,
        canRetry: () => true,
        meta: {},
        async setup(ctx) {
          showManaAndReserve(ctx);
          const { player2 } = ctx.game.playerSystem;
          for (const [index, blueprintId] of [RAIDER, INITIATE].entries()) {
            await ctx.script('summonMinion', {
              playerId: player2.id,
              blueprintId,
              spaceId: enemySpaceId(ctx, index),
              exhausted: false
            });
          }
          await ctx.script('setMana', { playerId: player2.id, amount: 0 });
          startGoal(ctx);
          watchPasses(ctx);
          ctx.objective.show(
            ctx.retryCount > 0
              ? 'Win the battlefield this turn. Hint: three minions can score 6.'
              : 'Win the battlefield this turn'
          );
          startKaleos(ctx);
        },
        teardown: stopKaleos,
        solveCondition: ctx => hasMoreInfluenceWhenTurnEnded(ctx, LEFT),
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        getFailureReason: ctx =>
          getUndoneFailure(ctx) ??
          'Kaleos had as much influence as you, or more. Compare what each of your minions costs with the influence it brings.',
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'Two of my own now fight for you, Argeon? They will cost you.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            text: 'Five cards in hand, but only <b>8 mana</b> this turn. Look at your two Deserters.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            showsManaCount: true,
            onEnter(ctx) {
              highlight(ctx, handElement(ctx));
            }
          },
          {
            rule: 'Off-faction',
            text: "The emblem at the top right of a card is its <b>faction</b>. A card that isn't from your deck's faction has <b>1 less Supply</b>, unless it is Neutral.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, lastCardInHandElement(ctx));
            }
          },
          {
            text: 'Kaleos has no mana left, but his two minions will score <b>4</b>. Beat that with your 8 mana.',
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
      {
        id: 1,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        endsWithTexts: true,
        setup(ctx) {
          ctx.objective.hide();
        },
        teardown() {},
        solveCondition: () => false,
        validateInput: () => ({
          isValid: false,
          reason: 'This exercise is over: read on.'
        }),
        textBoxes: [
          {
            rule: 'Mixing factions',
            text: "Off-faction cards can go in <b>any deck</b>, but each one provides you <b>1 less mana</b> while it's in your hand. Too many of them can cripple you!",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          }
        ]
      },
      // 3B. The Reserve. The end of a turn that can't be won
      {
        id: 2,
        newGame: {
          players: [
            {
              id: 'p1',
              name: 'Argeon Highmane',
              deck: {
                factionId: FACTION_IDS.LYONAR,
                cards: makeTutorialDeck([
                  ['tutorial-silverguard-outpost', 1],
                  [ARGEON, 1],
                  [CAVALIER, 1],
                  [LANCER, 1],
                  [QUARTERMASTER, 1]
                ])
              }
            },
            {
              id: 'p2',
              name: 'Kaleos Xaan',
              deck: {
                factionId: FACTION_IDS.SONGHAI,
                cards: makeTutorialDeck([
                  ['tutorial-silverguard-outpost', 1],
                  [RAIDER, 1],
                  [WATCHER, 1],
                  [GUARDIAN, 1],
                  [BLADE, 1]
                ])
              }
            }
          ],
          overrides: {
            config: {
              SHOULD_ROTATE_LOCATIONS: false,
              SHUFFLE_DECK_ON_GAME_START: false,
              START_OF_GAME_MULLIGANED_CARDS: 0,
              VICTORY_POINTS_TO_WIN: 2,
              MAX_TURNS: 2
            }
          }
        },
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup(ctx) {
          showManaAndReserve(ctx);
          const { player1, player2 } = ctx.game.playerSystem;
          for (const side of ['player1', 'player2'] as const) {
            for (const blueprintId of DECKS[side]) {
              await ctx.script('addCardToDeck', {
                playerId: ctx.game.playerSystem[side].id,
                blueprintId,
                position: 'bottom'
              });
            }
          }
          for (const index of [0, 1, 2]) {
            await ctx.script('summonMinion', {
              playerId: player2.id,
              blueprintId: INITIATE,
              spaceId: enemySpaceId(ctx, index),
              exhausted: true
            });
          }
          for (const [index, blueprintId] of [INITIATE, WATCHER].entries()) {
            await ctx.script('summonMinion', {
              playerId: player2.id,
              blueprintId,
              spaceId: player2.boardSide.base[index].id,
              exhausted: true
            });
          }
          await ctx.script('setInfluence', {
            playerId: player2.id,
            zone: LEFT,
            amount: KALEOS_INFLUENCE
          });
          await ctx.script('setInfluence', {
            playerId: player1.id,
            zone: LEFT,
            amount: PLAYER_INFLUENCE
          });
          // Kaleos gets this turn: the next one decides
          await ctx.script('setVictoryPoints', {
            playerId: player1.id,
            amount: 1
          });
          await ctx.script('setMana', { playerId: player2.id, amount: 0 });
          await ctx.script('setMana', {
            playerId: player1.id,
            amount: MANA_LEFT
          });
        },
        teardown() {},
        // not as soon as he is on the board: his effect comes after
        solveCondition: ctx => player(ctx).cardManager.reserve.size > 0,
        validateInput: (input, ctx) =>
          validatePlayingCard(
            quartermaster(ctx),
            input,
            ctx,
            getEmptyBaseSpaces(ctx)
          ),
        textBoxes: [
          {
            text: "This turn is lost: Kaleos has <b>6</b> influence, and you have 3 mana left. Don't fight for it: use that mana to prepare the next turn.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Reserve',
            text: 'To <b>Reserve</b> a card is to put the top card of your deck in your <b>Reserve</b>, face down. When the next turn starts, your Reserve is added to your hand, giving you <b>more mana</b> to work with.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, reserveElement(ctx));
            }
          },
          {
            rule: 'How to Reserve',
            text: 'You <b>cannot Reserve cards manually</b>. Only other card effects can do that.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            text: 'The Lancer and the <b>Quartermaster</b> both cost 3, but the Quartermaster also Reserves a card. Play him.',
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
      // the rest of that turn: the Quartermaster can still act, or not
      {
        id: 3,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          startKaleos(ctx);
          goToNextStepOnCardChoice(ctx);
        },
        teardown: stopKaleos,
        solveCondition: () => false,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'One card is in your Reserve. The Quartermaster can still <b>move</b> to the battlefield, to be there next turn. Then <b>end the turn</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      },
      // Turn 2, Kaleos acts first. It starts with the replace
      {
        id: 4,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup() {},
        teardown() {},
        solveCondition: hasTurnStarted(2),
        validateInput: validateKeepingBigTurn,
        textBoxes: [
          {
            text: 'Keep <b>Argeon</b> and the <b>Cavalier</b>. They cost 12 together: more than the 10 mana of a normal turn.',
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
      {
        id: 5,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          ctx.objective.show(
            ctx.retryCount > 0
              ? 'Win the battlefield this turn. Hint: Argeon only helps the minions that are already there when you play him.'
              : 'Win the battlefield this turn'
          );
        },
        teardown: stopKaleos,
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            rule: 'A sixth card',
            text: 'Reserved cards join your hand <b>after</b> you have drawn up to 5, and count for your mana: 6 cards give <b>12 mana</b>.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            showsManaCount: true,
            async onEnter(ctx) {
              await highlightOnceThere(ctx, () => lastCardInHandElement(ctx));
            }
          },
          {
            rule: 'When to Reserve',
            text: "You pay now for a bigger turn later: do it on a turn you can't win, or to afford your most expensive cards.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, null);
            }
          },
          {
            text: "Kaleos's three Initiates will score <b>6</b>. Play the <b>Cavalier</b>, then <b>Argeon</b>: he gives your other minions 1 more influence. Then move in and score.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
              startKaleos(ctx);
            }
          }
        ]
      }
    ]
  }
};
