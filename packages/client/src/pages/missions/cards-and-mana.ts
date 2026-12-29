import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_CORNER, SPEAKERS } from './speakers';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { INTERACTION_STATES } from '@game/engine/src/game/game.enums';
import { GAME_EVENTS } from '@game/engine/src/game/game.events';
import type { AnyCard } from '@game/engine/src/card/entities/card.entity';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import {
  canAfford,
  cardInHandElement,
  emptyBaseSpaceElement,
  enemySpaceId,
  findCardInHand,
  getEmptyBaseSpaces,
  getUndoneFailure,
  goToNextStepOn,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  hasTurnStarted,
  highlight,
  nthCardOf,
  startGoal,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  validatePlayingCard,
  watchPasses
} from '../../tutorial/tutorial-utils';

/**
 * Mission 2: Cards and Mana, see docs/tutorial-rework.md (Mission 2).
 * One game of 3 turns at most, first to 2 Victory Points: what it teaches is what goes from one turn to the next.
 * Turn 1: cost, Supply and mana, a guided first card, then the player has to win the battlefield with the 6 mana
 * that are left. Turn 2: the replace, drawing up to 5, unspent mana. From then on, free play.
 * Both decks are unshuffled, in an order that was tuned with the tutorial AI: a player who buys what they can
 * afford wins, one who never buys anything after turn 1 loses.
 * The player acts first on turns 1 and 3, Kaleos on turn 2.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const CAVALIER = 'tutorial-outpost-cavalier';
const CHAMPION = 'tutorial-outpost-champion';
const STRIKE = 'tutorial-focused-strike';

// cards are looked up again every time: after a retry, the cards of the previous game are stale
const cavalier = (ctx: TutorialContext) => nthCardOf(ctx, 'player1', CAVALIER)!;

const player = (ctx: TutorialContext) => ctx.game.playerSystem.player1;

const inHandElement = (ctx: TutorialContext, blueprintId: string) => {
  const card = findCardInHand(ctx, blueprintId);
  return card ? cardInHandElement(ctx, card) : null;
};

// the number itself, on a card in hand
const costElement = (ctx: TutorialContext, card: AnyCard) =>
  cardInHandElement(ctx, card)?.querySelector<HTMLElement>('.mana-cost') ??
  null;

const handElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.hand(player(ctx).id).element;

const manaElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.currentMana(player(ctx).id).element;

/** What there is to do with the mana that is left: it stays on screen during the free play, and follows it. */
const getManaAdvice = (ctx: TutorialContext) =>
  player(ctx).cardManager.hand.some(card => canAfford(ctx, card))
    ? `You have ${player(ctx).mana} mana left. <b>Play</b> what you can afford, <b>move</b> your minions in, and <b>score</b>.`
    : 'Nothing left that you can afford: <b>move</b> your minions in, and <b>score</b>.';

const startKaleos = (ctx: TutorialContext) => {
  // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
  ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
    battlefields: [LEFT],
    profiles: {
      'tutorial-xaan-initiate': TUTORIAL_AI_PROFILES.scorer,
      'tutorial-xaan-blade': TUTORIAL_AI_PROFILES.stalker
    }
  });
};

const stopKaleos = (ctx: TutorialContext) => {
  ctx.meta.stopOpponentAi?.();
};

const getFirstTurnFailure = (ctx: TutorialContext) =>
  getUndoneFailure(ctx) ??
  'Kaleos had more influence. Every minion you can afford is influence: play them early, so that they have time to move and score.';

export const cardsAndManaTutorial: TutorialMission = {
  // the id is what players' progress is saved under
  id: 'steel-and-shadow',
  name: 'Mission 2: Cards and Mana',
  location: 'windcliffe-stronghold',
  tagline: 'Your hand pays for itself: play cards, and plan the next turn.',
  nextMission: 'supply-lines',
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
              // turn 1. The Champion can't be afforded after the Cavalier: it's still there for the first replace
              [CAVALIER, 1],
              ['tutorial-outpost-lancer', 1],
              ['tutorial-outpost-recruit', 1],
              [STRIKE, 1],
              [CHAMPION, 1],
              // turns 2 and 3
              ['tutorial-outpost-lancer', 1],
              ['tutorial-outpost-guard', 1],
              [STRIKE, 1],
              ['tutorial-outpost-recruit', 1],
              ['tutorial-outpost-captain', 1],
              ['tutorial-outpost-striker', 1],
              ['tutorial-outpost-lancer', 1],
              [CAVALIER, 1],
              ['tutorial-outpost-recruit', 1],
              ['tutorial-outpost-guard', 1],
              [STRIKE, 1],
              ['tutorial-outpost-lancer', 1],
              ['tutorial-outpost-captain', 1]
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
              // turn 1: he spends 9 of his 10 mana on the first and the last
              ['tutorial-xaan-guardian', 1],
              ['tutorial-xaan-blade', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-xaan-watcher', 1],
              ['tutorial-xaan-raider', 1],
              // turns 2 and 3
              ['tutorial-xaan-blade', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-xaan-watcher', 1],
              ['tutorial-xaan-raider', 1],
              ['tutorial-xaan-guardian', 1],
              ['tutorial-xaan-initiate', 1],
              ['tutorial-xaan-blade', 1],
              ['tutorial-xaan-watcher', 1],
              ['tutorial-xaan-raider', 1],
              ['tutorial-xaan-guardian', 1]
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
          VICTORY_POINTS_TO_WIN: 2,
          MAX_TURNS: 3
        }
      }
    },
    boardType: 'single',
    meta: {},
    steps: [
      // Turn 1, the player acts first, with 10 mana
      {
        id: 0,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup(ctx) {
          const { displayedElements } = ctx.client.ui;
          // the mana is next to the Reserve
          displayedElements.reserveZone = true;
          displayedElements.mana = true;
          displayedElements.playerLevel = false;
          displayedElements.battleLog = false;

          await ctx.script('summonMinion', {
            playerId: ctx.game.playerSystem.player2.id,
            blueprintId: 'tutorial-xaan-watcher',
            spaceId: enemySpaceId(ctx, 0),
            exhausted: false
          });
        },
        teardown() {},
        solveCondition: ctx => cavalier(ctx).isOnBoard,
        validateInput: (input, ctx) =>
          validatePlayingCard(
            cavalier(ctx),
            input,
            ctx,
            getEmptyBaseSpaces(ctx)
          ),
        textBoxes: [
          {
            text: 'One skirmish, Argeon. Now face my army.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Cost',
            text: 'The number at the top left of a card is its <b>cost</b>: the <b>mana</b> it takes to play it.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, costElement(ctx, cavalier(ctx)));
            }
          },
          {
            rule: 'Supply',
            text: 'The number under the cost of a card is its <b>Supply</b>. When a turn starts, the Supply of <b>every card in your hand</b> is added up: that is your mana for the turn.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            showsManaCount: true,
            onEnter(ctx) {
              highlight(ctx, handElement(ctx));
            }
          },
          {
            text: 'You have 10 mana. The Champion alone would take 8: start with the <b>Cavalier</b>, for 4. Drag it to your Base.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, cavalier(ctx)),
              to: emptyBaseSpaceElement
            }
          }
        ]
      },
      // the rest of turn 1, played freely
      {
        id: 1,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          watchPasses(ctx);
          ctx.objective.show('Win the battlefield this turn');
          startKaleos(ctx);
          // the turn that is won ends with the replace of the next one, before the input that ended it does
          goToNextStepOn(ctx, callback =>
            ctx.game.on(
              GAME_EVENTS.INTERACTION_AFTER_CHANGE_STATE,
              async event => {
                if (event.data.to.state !== INTERACTION_STATES.CHOOSING_CARDS) {
                  return;
                }
                if (hasMoreInfluenceWhenTurnEnded(ctx, LEFT)) callback();
              }
            )
          );
        },
        teardown: stopKaleos,
        solveCondition: () => false,
        failedCondition: ctx =>
          hasRunOutOfTurns(ctx) && !hasMoreInfluenceWhenTurnEnded(ctx, LEFT),
        getFailureReason: getFirstTurnFailure,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            rule: 'Spending mana',
            text: 'Playing a card takes its cost from your mana, but not its Supply: mana is only counted <b>when a turn starts</b>.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            onEnter(ctx) {
              highlight(ctx, manaElement(ctx));
            }
          },
          {
            rule: 'Spells',
            text: 'A minion stays on the board. A <b>spell</b> has its effect at once, then goes to your discard pile.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, inHandElement(ctx, STRIKE));
            }
          },
          {
            // shown right away after a retry
            text: getManaAdvice,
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
      // Turn 2, Kaleos acts first. It starts with the replace
      {
        id: 2,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          ctx.objective.hide();
        },
        teardown() {},
        solveCondition: hasTurnStarted(2),
        validateInput: input =>
          input.type === 'chooseCards'
            ? { isValid: true }
            : { isValid: false, reason: 'Replace up to 2 cards first.' },
        textBoxes: [
          {
            rule: 'Replacing cards',
            text: 'From the second turn on, you may start a turn by putting up to <b>2 cards</b> from your hand under your deck.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await ctx.opponent.chooseCards([]);
            }
          },
          {
            text: "Put back what you don't want, or nothing at all. The Champion is strong, but takes most of a turn's mana: is it worth it?",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      },
      // Turns 2 and 3, played freely
      {
        id: 3,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          const objective = 'Win one more turn: get to 2 Victory Points';
          ctx.objective.show(
            ctx.retryCount > 0
              ? `${objective}. Hint: spend your mana every turn, and keep room on the battlefield for your best scorers.`
              : objective
          );
        },
        teardown: stopKaleos,
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx, 2),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            rule: 'Drawing cards',
            text: 'After replacing cards, you draw until you have <b>5 cards</b>. The more cards you play, the more you draw.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Unspent mana',
            text: "Mana you don't spend is <b>lost</b>: each turn starts with a new count.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            showsManaCount: true,
            // not with the previous text: the button of the replace leaves the mouse on a card, that is shown larger
            onEnter(ctx) {
              highlight(ctx, handElement(ctx));
            }
          },
          {
            text: ctx => {
              // it alternates: he does on turn 2
              const isKaleosFirst = ctx.game.turnSystem.elapsedTurns === 1;
              return `${isKaleosFirst ? 'Kaleos acts' : 'You act'} first this turn. ${getManaAdvice(ctx)}`;
            },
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
