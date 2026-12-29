import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_CORNER, SPEAKERS } from './speakers';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { AnyCard } from '@game/engine/src/card/entities/card.entity';
import type { ArtifactCard } from '@game/engine/src/card/entities/artifact.entity';
import type { PlayerOptions } from '@game/engine/src/player/player.entity';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import type {
  TutorialContext,
  TutorialStep
} from '@game/engine/src/tutorial/v2/tutorial';
import {
  cardInHandElement,
  cardOnBoardElement,
  emptyBaseSpaceElement,
  findMinionOf,
  getEmptyBaseSpaces,
  getScoresWhenTurnEnded,
  getUndoneFailure,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  highlight,
  highlightOnceThere,
  isCardDestroyed,
  isTouchDevice,
  locationElement,
  nthCardOf,
  startGoal,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  validatePlayingCard,
  validatePlayingSecret,
  watchPasses,
  type BattlefieldZone
} from '../../tutorial/tutorial-utils';

/**
 * Mission 5: Artifacts and Secrets, see docs/tutorial-rework.md (Mission 5).
 * Three exercises, each a game of its own that starts in the middle of a turn, on both battlefields.
 * 5A, the Banner: the left is a tie, and the right is won without help. Only the Lancer, before it scores, needs the
 * Banner.
 * 5B, a Secret: the Blade is about to destroy a Recruit on the left. After the Ward, the Lancer can be paid for the
 * right, not the Cavalier: with 1 mana left, the Ward doesn't trigger.
 * 5C, Kaleos's Secret: on the left, only the Captain survives the Snare. Scoring with the Recruit first takes the Lancer
 * to make up for it, who is needed on the right. Winning both battlefields wins the game, which ends the mission.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const BANNER = 'tutorial-war-banner';
const WARD = 'tutorial-hidden-ward';
const SNARE = 'tutorial-xaan-snare';
const RECRUIT = 'tutorial-outpost-recruit';
const LANCER = 'tutorial-outpost-lancer';
const STRIKER = 'tutorial-outpost-striker';
const GUARD = 'tutorial-outpost-guard';
const CAVALIER = 'tutorial-outpost-cavalier';
const CAPTAIN = 'tutorial-outpost-captain';
const CHAMPION = 'tutorial-outpost-champion';
const INITIATE = 'tutorial-xaan-initiate';
const BLADE = 'tutorial-xaan-blade';
const WATCHER = 'tutorial-xaan-watcher';
const RAIDER = 'tutorial-xaan-raider';
const GUARDIAN = 'tutorial-xaan-guardian';

type Side = 'player1' | 'player2';

const BASE_CONFIG = {
  SHOULD_ROTATE_LOCATIONS: false,
  SHUFFLE_DECK_ON_GAME_START: false,
  START_OF_GAME_MULLIGANED_CARDS: 0,
  // each exercise is over with the turn: nothing is asked before the next one
  CARDS_MULLIGANED_PER_TURN: 0,
  CARD_DRAW_MODE: 'fixed',
  CARDS_DRAWN_PER_TURN: 0
} as const;

/** The decks are the hands: the turns have already started. */
const makePlayers = (
  hands: Record<Side, string[]>
): [PlayerOptions, PlayerOptions] => [
  {
    id: 'p1',
    name: 'Argeon Highmane',
    deck: {
      factionId: FACTION_IDS.LYONAR,
      cards: makeTutorialDeck([
        ['tutorial-silverguard-outpost', 1],
        ...hands.player1.map((id): [string, number] => [id, 1])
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
        ...hands.player2.map((id): [string, number] => [id, 1])
      ])
    }
  }
];

// cards are looked up again every time: after a retry, the cards of the previous game are stale
const banner = (ctx: TutorialContext) =>
  nthCardOf<ArtifactCard>(ctx, 'player1', BANNER)!;
const ward = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player1', WARD)!;

const battlefieldOf = (
  ctx: TutorialContext,
  side: Side,
  zone: BattlefieldZone
) => {
  const { boardSide } = ctx.game.playerSystem[side];
  return zone === LEFT ? boardSide.leftBattlefield : boardSide.rightBattlefield;
};

type Position = {
  mana: Record<Side, number>;
  /** what Kaleos has already scored */
  influence: Record<BattlefieldZone, number>;
  minions: {
    side: Side;
    zone: BattlefieldZone | 'base';
    blueprintId: string;
    isExhausted?: boolean;
  }[];
};

/** The middle of a turn: what both players have left. */
const setUpPosition = async (ctx: TutorialContext, position: Position) => {
  const { displayedElements } = ctx.client.ui;
  displayedElements.reserveZone = true;
  displayedElements.mana = true;
  displayedElements.playerLevel = false;
  displayedElements.battleLog = false;

  for (const { side, zone, blueprintId, isExhausted } of position.minions) {
    const player = ctx.game.playerSystem[side];
    const spaces =
      zone === 'base'
        ? player.boardSide.base
        : battlefieldOf(ctx, side, zone).spaces;
    await ctx.script('summonMinion', {
      playerId: player.id,
      blueprintId,
      spaceId: spaces.find(space => space.isEmpty)!.id,
      exhausted: !!isExhausted
    });
  }
  for (const zone of [LEFT, RIGHT] as const) {
    await ctx.script('setInfluence', {
      playerId: ctx.game.playerSystem.player2.id,
      zone,
      amount: position.influence[zone]
    });
  }
  for (const side of ['player1', 'player2'] as const) {
    await ctx.script('setMana', {
      playerId: ctx.game.playerSystem[side].id,
      amount: position.mana[side]
    });
  }
};

const startKaleos = (ctx: TutorialContext) => {
  // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
  ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
    // the left is where he already is, in the exercise where he still has a minion to move
    battlefields: [RIGHT],
    profiles: {
      [RAIDER]: TUTORIAL_AI_PROFILES.scorer,
      [WATCHER]: TUTORIAL_AI_PROFILES.scorer
    }
  });
};

const stopKaleos = (ctx: TutorialContext) => {
  ctx.meta.stopOpponentAi?.();
};

const showGoal = (ctx: TutorialContext, hint: string) => {
  startGoal(ctx);
  watchPasses(ctx);
  const objective = 'Win both battlefields this turn';
  ctx.objective.show(
    ctx.retryCount > 0 ? `${objective}. Hint: ${hint}` : objective
  );
};

const getBannerFailure = (ctx: TutorialContext) => {
  const undone = getUndoneFailure(ctx);
  if (undone) return undone;
  const isUsed = banner(ctx).remainingDurability < banner(ctx).maxDurability;
  return isUsed
    ? `${getScoresWhenTurnEnded(ctx)} The Banner has to go to a minion that <b>hasn't scored yet</b>, on the battlefield where 1 more influence makes the difference.`
    : `${getScoresWhenTurnEnded(ctx)} You didn't use the War Banner: 1 more influence was enough.`;
};

const getWardFailure = (ctx: TutorialContext) => {
  const isWaiting = !!battlefieldOf(ctx, 'player1', LEFT).secretCard;
  const recruits = ctx.game.playerSystem.player1.minions.filter(
    ({ blueprintId }) => blueprintId === RECRUIT
  );
  if (isWaiting && recruits.length < 2) {
    return "The Blade attacked, but your Ward didn't trigger: it needed <b>2 mana</b>, and you had spent it.";
  }
  return getUndoneFailure(ctx) ?? getScoresWhenTurnEnded(ctx);
};

const getSnareFailure = (ctx: TutorialContext) => {
  const victim = [RECRUIT, LANCER].find(id =>
    isCardDestroyed(ctx, nthCardOf(ctx, 'player1', id)!.id)
  );
  if (victim) {
    const { name } = nthCardOf(ctx, 'player1', victim)!.blueprint;
    return `The Snare destroyed your ${name} before its influence counted. Which of your minions survives 3 damage?`;
  }
  return getUndoneFailure(ctx) ?? getScoresWhenTurnEnded(ctx);
};

/** A step that is only read, once an exercise is won. */
const makeReadStep = (
  id: number,
  textBoxes: TutorialStep['textBoxes']
): TutorialStep => ({
  id,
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
  textBoxes
});

export const artifactsAndSecretsTutorial: TutorialMission = {
  id: 'artifacts-and-secrets',
  name: 'Mission 5: Artifacts and Secrets',
  location: 'xaan-undercity',
  tagline: 'A banner for your minions, and traps for those who attack them.',
  nextMission: 'final-clash',
  options: {
    gameOptions: {
      players: makePlayers({
        player1: [BANNER, CAPTAIN],
        player2: [WATCHER, GUARDIAN]
      }),
      rngSeed: 'tutorial-seed',
      history: [],
      overrides: { config: BASE_CONFIG }
    },
    boardType: 'double',
    meta: {},
    steps: [
      // 5A. The Artifact
      {
        id: 0,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup: ctx =>
          setUpPosition(ctx, {
            mana: { player1: 4, player2: 0 },
            influence: { [LEFT]: 2, [RIGHT]: 0 },
            minions: [
              { side: 'player1', zone: LEFT, blueprintId: LANCER },
              { side: 'player1', zone: RIGHT, blueprintId: RECRUIT },
              { side: 'player1', zone: RIGHT, blueprintId: STRIKER },
              {
                side: 'player2',
                zone: LEFT,
                blueprintId: INITIATE,
                isExhausted: true
              },
              { side: 'player2', zone: RIGHT, blueprintId: RAIDER }
            ]
          }),
        teardown() {},
        solveCondition: ctx => banner(ctx).location === CARD_LOCATIONS.BASE,
        validateInput: (input, ctx) =>
          validatePlayingCard(banner(ctx), input, ctx, getEmptyBaseSpaces(ctx)),
        textBoxes: [
          {
            text: 'You fight under a banner, Argeon. I fight from the shadows.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true
          },
          {
            rule: 'Artifacts',
            text: "An <b>Artifact</b> is played in your Base, and stays there from turn to turn. It can't be attacked.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, cardInHandElement(ctx, banner(ctx)));
            }
          },
          {
            text: 'It is the middle of a turn, and you have 4 mana left. Play your <b>War Banner</b>, for 3.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, banner(ctx)),
              to: emptyBaseSpaceElement
            }
          }
        ]
      },
      {
        id: 1,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          showGoal(ctx, 'on which side is 1 more influence missing?');
        },
        teardown: stopKaleos,
        solveCondition: ctx => hasMoreInfluenceWhenTurnEnded(ctx, 'both'),
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        getFailureReason: getBannerFailure,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            rule: 'Artifact abilities',
            text: 'Most Artifacts have an <b>ability</b>, that you can use <b>once per turn</b> for its cost in mana.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, cardOnBoardElement(ctx, banner(ctx)));
            }
          },
          {
            rule: 'Instant',
            text: 'Normally, your opponent acts after you. After an <b>Instant</b> ability, you act again right away.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            text: `The Banner gives a minion <b>+1 influence</b> this turn. ${
              isTouchDevice
                ? 'Tap it, then <b>Empower</b>'
                : 'Click the <b>gold button</b> on it'
            }, then choose the minion that needs it, <b>before it scores</b>. Win both battlefields.`,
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
      },
      makeReadStep(2, [
        {
          rule: 'Durability',
          text: 'The number at the bottom right of an Artifact is its <b>durability</b>. Using its ability can lower it: at 0, the Artifact is destroyed.',
          anchor: LIEUTENANT_CORNER,
          canManuallyAdvance: true,
          onEnter(ctx) {
            highlight(ctx, cardOnBoardElement(ctx, banner(ctx)));
          }
        },
        {
          text: 'Your Banner has <b>1 durability</b> left: you could use it once more, on a later turn.',
          speaker: SPEAKERS.lieutenant,
          anchor: LIEUTENANT_CORNER,
          canManuallyAdvance: true
        }
      ]),
      // 5B. The player's Secret
      {
        id: 3,
        newGame: {
          players: makePlayers({
            player1: [WARD, LANCER, CAVALIER],
            player2: [RAIDER, GUARDIAN]
          }),
          overrides: { config: BASE_CONFIG }
        },
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup: ctx =>
          setUpPosition(ctx, {
            mana: { player1: 6, player2: 0 },
            influence: { [LEFT]: 2, [RIGHT]: 0 },
            minions: [
              { side: 'player1', zone: LEFT, blueprintId: RECRUIT },
              { side: 'player1', zone: LEFT, blueprintId: RECRUIT },
              { side: 'player2', zone: LEFT, blueprintId: BLADE },
              {
                side: 'player2',
                zone: LEFT,
                blueprintId: INITIATE,
                isExhausted: true
              },
              { side: 'player2', zone: 'base', blueprintId: WATCHER }
            ]
          }),
        teardown() {},
        solveCondition: ctx =>
          !!battlefieldOf(ctx, 'player1', LEFT).secretCard,
        validateInput: (input, ctx) =>
          validatePlayingSecret(ward(ctx), input, ctx, LEFT),
        textBoxes: [
          {
            text: "Kaleos's <b>Blade</b> is ready: it is about to destroy one of your Recruits. You have a <b>Secret</b> against that.",
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              void highlightOnceThere(ctx, () => {
                const blade = findMinionOf(ctx, 'player2', BLADE);
                return blade && cardOnBoardElement(ctx, blade);
              });
            }
          },
          {
            rule: 'Secrets',
            text: 'A <b>Secret</b> is placed face down on a battlefield. It <b>triggers by itself</b>, once, when what its text describes happens on that battlefield.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, cardInHandElement(ctx, ward(ctx)));
            }
          },
          {
            rule: 'The cost of a Secret',
            text: "You pay <b>1 mana</b> to place a Secret, and <b>the rest when it triggers</b>. If you can't pay the rest, it doesn't trigger.",
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true
          },
          {
            text: 'Hidden Ward deals 3 damage to an enemy that <b>attacks</b>. Place it on the left, where the Blade is.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, ward(ctx)),
              to: ctx => locationElement(ctx, LEFT)
            }
          }
        ]
      },
      {
        id: 4,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          showGoal(
            ctx,
            'which minion can you play, and still have 2 mana for the Ward?'
          );
        },
        teardown: stopKaleos,
        solveCondition: ctx => hasMoreInfluenceWhenTurnEnded(ctx, 'both'),
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        getFailureReason: getWardFailure,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'You paid 1 of the 3 mana. The purple number is what your Ward still needs: <b>2</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              const { currentMana } = ctx.client.ui.DOMSelectors;
              highlight(
                ctx,
                currentMana(ctx.game.playerSystem.player1.id).element
              );
            }
          },
          {
            text: "Win both battlefields. Kaleos's Watcher is about to take the right: you need a minion there too.",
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
      },
      makeReadStep(5, [
        {
          rule: 'Keeping mana',
          text: "Mana you keep for a Secret is lost if the turn ends before it triggers. The Secret <b>stays</b>: it can still trigger on a later turn.",
          anchor: LIEUTENANT_CORNER,
          canManuallyAdvance: true
        }
      ]),
      // 5C. Kaleos's Secret
      {
        id: 6,
        newGame: {
          players: makePlayers({
            player1: [GUARD, CHAMPION],
            player2: [RAIDER, GUARDIAN]
          }),
          // winning both battlefields wins the game
          overrides: { config: { ...BASE_CONFIG, VICTORY_POINTS_TO_WIN: 2 } }
        },
        canRetry: () => true,
        meta: {},
        async setup(ctx) {
          await setUpPosition(ctx, {
            mana: { player1: 0, player2: 2 },
            influence: { [LEFT]: 3, [RIGHT]: 1 },
            minions: [
              { side: 'player1', zone: LEFT, blueprintId: RECRUIT },
              { side: 'player1', zone: LEFT, blueprintId: CAPTAIN },
              { side: 'player1', zone: 'base', blueprintId: LANCER },
              {
                side: 'player2',
                zone: LEFT,
                blueprintId: INITIATE,
                isExhausted: true
              },
              {
                side: 'player2',
                zone: LEFT,
                blueprintId: WATCHER,
                isExhausted: true
              },
              {
                side: 'player2',
                zone: RIGHT,
                blueprintId: BLADE,
                isExhausted: true
              }
            ]
          });
          await ctx.script('placeSecret', {
            playerId: ctx.game.playerSystem.player2.id,
            blueprintId: SNARE,
            zone: LEFT
          });
          showGoal(ctx, 'who scores first on the left?');
        },
        teardown: stopKaleos,
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        getFailureReason: getSnareFailure,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            rule: 'Enemy Secrets',
            text: 'You see that your opponent has a Secret, but <b>not which one</b>. If they keep some mana, expect it to trigger.',
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              void highlightOnceThere(ctx, () => {
                const secret = battlefieldOf(ctx, 'player2', LEFT).secretCard;
                return secret && cardOnBoardElement(ctx, secret);
              });
            }
          },
          {
            text: 'Kaleos has kept <b>2 mana</b>: what a Secret that costs 3 still needs.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              const { currentMana } = ctx.client.ui.DOMSelectors;
              highlight(
                ctx,
                currentMana(ctx.game.playerSystem.player2.id).element
              );
            }
          },
          {
            text: 'Our scouts know this one. The first of your minions to <b>score</b> on the left takes <b>3 damage</b>, before its influence counts. Win both battlefields.',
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
