import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_CORNER, SPEAKERS } from './speakers';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { MinionCard } from '@game/engine/src/card/entities/minion.entity';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import {
  emptyBaseSpaceElement,
  getLocationCard,
  getScoresWhenTurnEnded,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  highlight,
  locationElement,
  minionSpaceElement,
  startGoal,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  validateMovingMinionToBase,
  type BattlefieldZone
} from '../../tutorial/tutorial-utils';

/**
 * Mission 4: Two Battlefields, see docs/tutorial-rework.md (Mission 4).
 * Two exercises, each a game of its own.
 * 4A, one turn without cards: the Lancer is enough on the left, where the Location gives it 1 more influence, and
 * both minions of the Base have to go right.
 * 4B, a skirmish of 4 turns with cards and Locations that rotate, first to 3 Victory Points: it starts by giving up
 * the left. Both decks are unshuffled, in an order that was tuned with the tutorial AI: a player who goes where
 * minions are needed wins, one who sends them all to the same battlefield loses.
 * The player acts first on turns 1 and 3, Kaleos on turns 2 and 4.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const LANCER = 'tutorial-outpost-lancer';
const RECRUIT = 'tutorial-outpost-recruit';
const STRIKER = 'tutorial-outpost-striker';
const INITIATE = 'tutorial-xaan-initiate';
const WATCHER = 'tutorial-xaan-watcher';
const RAIDER = 'tutorial-xaan-raider';
const BLADE = 'tutorial-xaan-blade';

/** What Kaleos has left on the first turn of the skirmish: his two minions cost the rest. */
const KALEOS_MANA = 3;
const SKIRMISH_TURNS = 4;

// the one that starts on the left, in both exercises. Looked up again every time: after a retry, the cards of the
// previous game are stale. The skirmish has others in the deck, that were created before it
const lancer = (ctx: TutorialContext) =>
  ctx.game.cardSystem.cards.findLast(
    card =>
      card.blueprintId === LANCER &&
      card.player.equals(ctx.game.playerSystem.player1)
  ) as MinionCard;

const spacesOf = (
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  zone: BattlefieldZone
) => {
  const { boardSide } = ctx.game.playerSystem[player];
  return (
    zone === LEFT ? boardSide.leftBattlefield : boardSide.rightBattlefield
  ).spaces;
};

const spaceElement = (ctx: TutorialContext, spaceId: string) =>
  ctx.client.ui.DOMSelectors.boardSpace(spaceId).element;

// an empty one, in the first exercise
const baseSpaceElement = (ctx: TutorialContext) =>
  spaceElement(ctx, ctx.game.playerSystem.player1.boardSide.base[2].id);

const rightSpaceElement = (index: number) => (ctx: TutorialContext) =>
  spaceElement(ctx, spacesOf(ctx, 'player1', RIGHT)[index].id);

const summon = (
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string,
  spaceId: string,
  exhausted = false
) =>
  ctx.script('summonMinion', {
    playerId: ctx.game.playerSystem[player].id,
    blueprintId,
    spaceId,
    exhausted
  });

const startKaleos = (ctx: TutorialContext) => {
  // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
  ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
    profiles: {
      [INITIATE]: TUTORIAL_AI_PROFILES.scorer,
      [BLADE]: TUTORIAL_AI_PROFILES.stalker
    }
  });
};

const stopKaleos = (ctx: TutorialContext) => {
  ctx.meta.stopOpponentAi?.();
};

const getSplitFailure = (ctx: TutorialContext) => {
  const scores = getScoresWhenTurnEnded(ctx);
  return `${scores} Winning by 1 is enough: how many of your minions does each side need?`;
};

/** What the next turn changes, so that it can be prepared. */
const getSkirmishAdvice = (ctx: TutorialContext) => {
  const { elapsedTurns } = ctx.game.turnSystem;
  if (elapsedTurns === 0) {
    return `Kaleos spent most of his mana on the left. You have <b>${ctx.game.playerSystem.player1.mana} mana</b>: take the right.`;
  }
  if (elapsedTurns >= SKIRMISH_TURNS - 1) {
    return 'This is the <b>last turn</b>: nothing is worth saving.';
  }
  // there is none while they rotate
  const location = getLocationCard(ctx, LEFT)?.blueprint.name;
  return location
    ? `Next turn, <b>${location}</b> will be on the right. Win where you can, and don't spend more there than you need.`
    : "Win where you can, and don't spend more there than you need.";
};

export const twoBattlefieldsTutorial: TutorialMission = {
  id: 'two-fronts',
  name: 'Mission 4: Two Battlefields',
  location: 'vanguard-summit',
  tagline:
    'Each battlefield gives its own Victory Point: choose who goes where.',
  nextMission: 'artifacts-and-secrets',
  options: {
    gameOptions: {
      players: [
        {
          id: 'p1',
          name: 'Argeon Highmane',
          deck: { cards: makeTutorialDeck([['tutorial-moonlit-pass', 1]]) }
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
    boardType: 'double',
    meta: {},
    steps: [
      // 4A. Split your minions
      {
        id: 0,
        canRetry: () => true,
        meta: {},
        async setup(ctx) {
          const { displayedElements } = ctx.client.ui;
          displayedElements.reserveZone = false;
          displayedElements.mana = false;
          displayedElements.playerLevel = false;
          displayedElements.battleLog = false;

          const { player1, player2 } = ctx.game.playerSystem;
          const { base } = player1.boardSide;
          await summon(
            ctx,
            'player1',
            LANCER,
            spacesOf(ctx, 'player1', LEFT)[1].id
          );
          await summon(ctx, 'player1', RECRUIT, base[4].id);
          await summon(ctx, 'player1', STRIKER, base[5].id);
          await summon(
            ctx,
            'player2',
            WATCHER,
            spacesOf(ctx, 'player2', LEFT)[1].id,
            true
          );
          await summon(
            ctx,
            'player2',
            INITIATE,
            spacesOf(ctx, 'player2', RIGHT)[1].id,
            true
          );
          // what both of them have scored
          for (const zone of [LEFT, RIGHT]) {
            await ctx.script('setInfluence', {
              playerId: player2.id,
              zone,
              amount: 2
            });
          }
          startGoal(ctx);
          ctx.objective.show('Win both battlefields this turn');
          startKaleos(ctx);
        },
        teardown: stopKaleos,
        solveCondition: ctx => hasMoreInfluenceWhenTurnEnded(ctx, 'both'),
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        getFailureReason: getSplitFailure,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: "Two battlefields, Argeon. You can't be on both.",
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Two battlefields',
            text: 'When a turn ends, <b>each battlefield</b> gives 1 Victory Point to the player with more influence there.<br />Minions only score and fight on the battlefield they are on.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Locations',
            text: 'The card in the middle of a battlefield is its <b>Location</b>. Its effect applies to the minions of <b>both players</b> there.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, locationElement(ctx, LEFT));
            }
          },
          {
            text: 'On the left, <b>Moonlit Pass</b> gives every minion 1 more influence: your Lancer has 3 there.',
            speaker: SPEAKERS.lieutenant,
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
            rule: 'Changing battlefields',
            text: "A minion <b>can't go from one battlefield to the other</b>. It has to go back to its Base first, and a minion moves only once per turn: it takes <b>two turns</b>.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, minionSpaceElement(ctx, lancer(ctx)));
            },
            paths: [
              {
                from: ctx => minionSpaceElement(ctx, lancer(ctx)),
                to: rightSpaceElement(0),
                isForbidden: true
              },
              {
                from: ctx => minionSpaceElement(ctx, lancer(ctx)),
                to: baseSpaceElement,
                label: 'This turn'
              },
              {
                from: baseSpaceElement,
                to: rightSpaceElement(1),
                label: 'Next turn'
              }
            ]
          },
          {
            text: 'Kaleos has scored 2 on each side, and his minions are exhausted. Win <b>both</b> battlefields.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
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
            rule: 'Just enough',
            text: 'Winning a battlefield by 1 or by 5 gives the same Victory Point. The influence you have too much of on one side is missing on the other.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          }
        ]
      },
      // 4B. Skirmish. Turn 1 starts by giving up the left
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
                  // the left Location on turn 1, then the one that comes in on turn 3
                  ['tutorial-moonlit-pass', 1],
                  ['tutorial-windcliffe-watch', 1],
                  // turn 1
                  ['tutorial-outpost-cavalier', 1],
                  [RECRUIT, 1],
                  [STRIKER, 1],
                  [LANCER, 1],
                  ['tutorial-focused-strike', 1],
                  // the next turns
                  ['tutorial-outpost-guard', 1],
                  ['tutorial-focused-strike', 1],
                  [RECRUIT, 1],
                  ['tutorial-outpost-captain', 1],
                  [LANCER, 1],
                  [STRIKER, 1],
                  ['tutorial-outpost-cavalier', 1],
                  [RECRUIT, 1],
                  [LANCER, 1],
                  ['tutorial-outpost-guard', 1],
                  ['tutorial-focused-strike', 1],
                  ['tutorial-outpost-captain', 1],
                  [RECRUIT, 1],
                  ['tutorial-outpost-cavalier', 1],
                  [LANCER, 1],
                  [STRIKER, 1],
                  [RECRUIT, 1]
                ])
              }
            },
            {
              id: 'p2',
              name: 'Kaleos Xaan',
              deck: {
                factionId: FACTION_IDS.SONGHAI,
                cards: makeTutorialDeck([
                  // the right Location on turn 1, then the one that comes in on turn 2
                  ['tutorial-silverguard-outpost', 1],
                  ['tutorial-sunforge-arena', 1],
                  // turn 1: he can only afford the first
                  [WATCHER, 1],
                  [INITIATE, 2],
                  [BLADE, 1],
                  [INITIATE, 1],
                  // the next turns
                  [RAIDER, 1],
                  [WATCHER, 1],
                  [INITIATE, 1],
                  [RAIDER, 1],
                  [BLADE, 1],
                  [WATCHER, 1],
                  [INITIATE, 1],
                  [RAIDER, 1],
                  [WATCHER, 1],
                  [BLADE, 1],
                  [INITIATE, 1],
                  [WATCHER, 1],
                  [RAIDER, 1],
                  [INITIATE, 1]
                ])
              }
            }
          ],
          overrides: {
            config: {
              SHOULD_ROTATE_LOCATIONS: true,
              SHUFFLE_DECK_ON_GAME_START: false,
              START_OF_GAME_MULLIGANED_CARDS: 0,
              VICTORY_POINTS_TO_WIN: 3,
              MAX_TURNS: SKIRMISH_TURNS
            }
          }
        },
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup(ctx) {
          const { displayedElements } = ctx.client.ui;
          displayedElements.reserveZone = true;
          displayedElements.mana = true;

          await summon(
            ctx,
            'player1',
            LANCER,
            spacesOf(ctx, 'player1', LEFT)[1].id
          );
          const [first, second] = spacesOf(ctx, 'player2', LEFT);
          await summon(ctx, 'player2', RAIDER, first.id);
          await summon(ctx, 'player2', WATCHER, second.id);
          await ctx.script('setMana', {
            playerId: ctx.game.playerSystem.player2.id,
            amount: KALEOS_MANA
          });
        },
        teardown() {},
        solveCondition: ctx => lancer(ctx).location === CARD_LOCATIONS.BASE,
        validateInput: (input, ctx) =>
          validateMovingMinionToBase(lancer(ctx), input, ctx),
        textBoxes: [
          {
            text: 'Now with cards: <b>3 Victory Points</b> to win. Kaleos already has two minions on the left, against your Lancer.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Rotation',
            text: 'When a new turn starts, the right Location leaves, the left one <b>takes its place</b>, and a new one comes in on the left. Minions stay where they are.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            paths: [
              { from: ctx => locationElement(ctx, RIGHT), to: 'right' },
              {
                from: ctx => locationElement(ctx, LEFT),
                to: ctx => locationElement(ctx, RIGHT)
              },
              { from: 'left', to: ctx => locationElement(ctx, LEFT) }
            ]
          },
          {
            text: 'Next turn, Moonlit Pass will be on the right. Leave the left to Kaleos: <b>move</b> your Lancer back to your Base, and it can go right next turn.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            gesture: {
              from: ctx => minionSpaceElement(ctx, lancer(ctx)),
              to: emptyBaseSpaceElement
            }
          }
        ]
      },
      // the rest of the skirmish, played freely
      {
        id: 3,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          const objective = 'Get 3 Victory Points';
          ctx.objective.show(
            ctx.retryCount > 0
              ? `${objective}. Hint: look at both battlefields before each move, and send your minion where it changes who wins.`
              : objective
          );
          startKaleos(ctx);
        },
        teardown: stopKaleos,
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx, SKIRMISH_TURNS),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: getSkirmishAdvice,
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
