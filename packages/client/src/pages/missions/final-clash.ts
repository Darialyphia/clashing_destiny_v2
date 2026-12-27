import type { AnyCard } from '@game/engine/src/card/entities/card.entity';
import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { KALEOS_CORNER, LIEUTENANT_ABOVE_DECK, SPEAKERS } from './speakers';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import {
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';
import { GAME_EVENTS } from '@game/engine/src/game/game.events';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import {
  cardInHandElement,
  cardOnBoardElement,
  emptyBaseSpaceElement,
  getCardChoicesOfPlayer1,
  getEmptyBaseSpaces,
  goToNextStepOn,
  hasLostGame,
  hasMoreInfluenceWhenTurnEnded,
  hasRunOutOfTurns,
  hasTurnStarted,
  highlight,
  isTouchDevice,
  nthCardOf,
  onCardOnBoardRead,
  startGoal,
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  validatePlayingCard,
  validateReplacing,
  type BattlefieldZone
} from '../../tutorial/tutorial-utils';

/**
 * Mission 5: The Final Clash, see docs/tutorial-plan.md (Mission 5).
 * Teaches the opening replace, Location effects, their rotation and the Location deck, Artifacts and the full
 * win condition, then plays the rest of the match against the tutorial AI. Live rules: 7 Victory Points or the
 * lead after turn 8, rotating Locations, an opening replace of 3.
 * Both decks are unshuffled, in a curated order. Initiative alternates every turn: the player acts first on
 * odd turns. The Locations come in this order: Moonlit Pass (left) and Xaan Gardens (right) on turn 1, Mistveil
 * Marsh on turn 2, Sunforge Arena on turn 3, then they cycle.
 * Turn 1 is played freely against a gentle Kaleos (he only scores), and is retried if no battlefield is won.
 * Turn 2 teaches the rotation and the Arclyte Regalia, and sends Argeon to the Reserve. On turn 3 Argeon takes
 * the field, Kaleos answers, and free play runs to the end of the match.
 * A retry only restarts the free play it failed: the guided beats are never played twice.
 */

const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

// where the Lieutenant speaks from: off the board, above our deck
const LIEUTENANT_CORNER = LIEUTENANT_ABOVE_DECK;

const FIRST_TURN_OBJECTIVE = 'Win at least one battlefield this turn';
const FIRST_TURN_HINT =
  'he holds the right. Take the left: move a soldier there, then score with it.';
const MATCH_HINT =
  'his Executioners hunt exhausted soldiers: keep your scorers out of their reach, or strike first.';

const PLAYER_DECK: Array<[string, number]> = [
  // the Location deck: Moonlit Pass comes in on turn 1, Sunforge Arena on turn 3
  ['tutorial-moonlit-pass', 1],
  ['tutorial-sunforge-arena', 1],
  // the opening hand: the Ballista is the card to replace
  ['tutorial-windblade-adept', 1],
  ['tutorial-silverguard-knight', 1],
  ['tutorial-sunforge-ballista', 1],
  ['tutorial-arclyte-regalia', 1],
  ['tutorial-azurite-lion', 1],
  // drawn in place of the Ballista
  ['tutorial-sunstone-templar', 1],
  // the rest of the match
  ['tutorial-true-strike', 1],
  ['tutorial-windblade-adept', 1],
  ['tutorial-quartermaster', 1],
  ['tutorial-silverguard-knight', 1],
  ['tutorial-holy-immolation', 1],
  ['tutorial-azurite-lion', 1],
  ['tutorial-sunstone-templar', 1],
  ['tutorial-true-strike', 1],
  ['tutorial-windblade-adept', 1],
  ['tutorial-silverguard-knight', 1],
  ['tutorial-sunforge-colossus', 1],
  ['tutorial-azurite-lion', 1],
  ['tutorial-true-strike', 1],
  ['tutorial-sunstone-templar', 1],
  ['tutorial-windblade-adept', 1],
  ['tutorial-silverguard-knight', 1],
  ['tutorial-quartermaster', 1],
  ['tutorial-azurite-lion', 1],
  ['tutorial-true-strike', 1],
  ['tutorial-windblade-adept', 1]
];

const KALEOS_DECK: Array<[string, number]> = [
  // the Location deck: Xaan Gardens comes in on turn 1, Mistveil Marsh on turn 2
  ['tutorial-xaan-gardens', 1],
  ['tutorial-mistveil-marsh', 1],
  // his opening hand: Kaleos Xaan waits for turn 3
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-kaleos-xaan', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-executioner', 1],
  // the rest of the match: few Wardens, so a careful player can take the battlefields back
  ['tutorial-kaleos-warden', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-executioner', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-veiled-snare', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-executioner', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1],
  ['tutorial-xaan-sentry', 1],
  ['tutorial-xaan-initiate', 1]
];

// cards are looked up again every time: after a retry, the cards of the previous game are stale
const ballista = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player1', 'tutorial-sunforge-ballista')!;

const regalia = (ctx: TutorialContext) =>
  nthCardOf<AnyCard>(ctx, 'player1', 'tutorial-arclyte-regalia')!;

// created in the Reserve on turn 2
const argeon = (ctx: TutorialContext) =>
  nthCardOf(ctx, 'player1', 'tutorial-argeon-highmane');

const KALEOS_XAAN = 'tutorial-kaleos-xaan';

// a battlefield briefly has no Location while they rotate
const locationOf = (ctx: TutorialContext, zone: BattlefieldZone) => {
  const key = zone === LEFT ? 'leftBattlefield' : 'rightBattlefield';
  const { player1, player2 } = ctx.game.playerSystem;
  return (
    player1.boardSide[key].locationCard ?? player2.boardSide[key].locationCard
  );
};

const locationOnBoardElement = (
  ctx: TutorialContext,
  zone: BattlefieldZone
) => {
  const location = locationOf(ctx, zone);
  return location ? cardOnBoardElement(ctx, location) : null;
};

const isRegaliaUsed = (ctx: TutorialContext) => regalia(ctx).isExhausted;

// the opening replace runs once the game has started, a moment after the first step
const whenChoosingCards = (ctx: TutorialContext) =>
  new Promise<void>(resolve => {
    if (ctx.game.interaction.getState() === INTERACTION_STATES.CHOOSING_CARDS) {
      return resolve();
    }
    const unsub = ctx.game.on(
      GAME_EVENTS.INTERACTION_AFTER_CHANGE_STATE,
      async event => {
        if (event.data.to.state !== INTERACTION_STATES.CHOOSING_CARDS) return;
        unsub();
        resolve();
      }
    );
  });

// the guided turns need the Regalia on turn 2: it can't be played or replaced before
const validateKeepingRegalia = (
  input: SerializedInput,
  ctx: TutorialContext
) => {
  const reason = 'Keep the Arclyte Regalia for now: we will need it next turn.';
  const card = regalia(ctx);
  if (input.type === 'declarePlayCard' && input.payload.id === card.id) {
    return { isValid: false as const, reason };
  }
  if (input.type === 'chooseCards') {
    const choices = getCardChoicesOfPlayer1(ctx);
    const isReplaced = input.payload.indices.some(index =>
      choices[index]?.equals(card)
    );
    if (isReplaced) return { isValid: false as const, reason };
  }
  return { isValid: true as const };
};

const validateUsingRegalia = (input: SerializedInput, ctx: TutorialContext) => {
  const reason = isTouchDevice
    ? 'Tap the Arclyte Regalia, then Empower, then one of your soldiers.'
    : 'Hover the Arclyte Regalia, click Empower, then pick one of your soldiers.';
  if (input.type === 'declareUseCardAbility') {
    return input.payload.cardId === regalia(ctx).id
      ? { isValid: true as const }
      : { isValid: false as const, reason };
  }
  // the ability only targets allies
  if (
    input.type === 'selectCardOnBoard' ||
    input.type === 'commitCardSelection' ||
    input.type === 'cancelInteraction'
  ) {
    return { isValid: true as const };
  }
  return { isValid: false as const, reason };
};

// Kaleos during the guided turns: he never attacks, stays in his Gardens' battlefield, and keeps Kaleos Xaan for turn 3
const startGentleKaleos = (
  ctx: TutorialContext,
  playable: (blueprintId: string) => boolean,
  battlefields?: BattlefieldZone[]
) => {
  // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
  ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
    defaultProfile: TUTORIAL_AI_PROFILES.scorer,
    playPriority: card => (playable(card.blueprintId) ? card.manaCost : null),
    battlefields
  });
};

const stopKaleos = (ctx: TutorialContext) => {
  ctx.meta.stopOpponentAi?.();
};

const matchObjective = (ctx: TutorialContext) => {
  const { VICTORY_POINTS_TO_WIN, MAX_TURNS } = ctx.game.config;
  const objective = `Reach ${VICTORY_POINTS_TO_WIN} Victory Points, or lead when turn ${MAX_TURNS} ends`;
  return ctx.retryCount > 0 ? `${objective}. Hint: ${MATCH_HINT}` : objective;
};

export const finalClashTutorial: TutorialMission = {
  id: 'final-clash',
  name: 'Mission 5: The Final Clash',
  location: 'field-of-broken-blades',
  tagline:
    'Kaleos takes the field himself. Lead Argeon Highmane into a real battle.',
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
      // the live rules, with unshuffled decks
      overrides: {
        config: {
          SHOULD_ROTATE_LOCATIONS: true,
          SHUFFLE_DECK_ON_GAME_START: false,
          CARD_DRAW_MODE: 'threshold',
          CARDS_DRAWN_PER_TURN: 5,
          CARDS_MULLIGANED_PER_TURN: 2,
          INITIAL_HAND_SIZE: 5,
          START_OF_GAME_MULLIGANED_CARDS: 3,
          VICTORY_POINTS_TO_WIN: 7,
          MAX_TURNS: 8,
          SHOULD_PAY_MANA: true
        }
      }
    },
    boardType: 'double',
    meta: {},
    steps: [
      // the opening replace, before turn 1
      {
        id: 0,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          const { displayedElements } = ctx.client.ui;
          displayedElements.reserveZone = true;
          displayedElements.mana = true;
          displayedElements.playerLevel = false;
          displayedElements.battleLog = true;
          // step conditions are only checked when an input ends: the turn starts after the replace's last input
          goToNextStepOn(ctx, callback =>
            ctx.game.on(GAME_EVENTS.AFTER_CHANGE_PHASE, async event => {
              if (event.data.to.state === GAME_PHASES.MAIN) callback();
            })
          );
        },
        teardown() {},
        solveCondition: () => false,
        validateInput(input, ctx) {
          return validateReplacing(
            input,
            ctx,
            [ballista(ctx)],
            'Replace the Sunforge Ballista, and only it.'
          );
        },
        textBoxes: [
          {
            text: 'Enough raids, Argeon. Today I come for you myself.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await whenChoosingCards(ctx);
              // Kaleos keeps his hand
              await ctx.opponent.chooseCards([]);
            }
          },
          {
            text: 'Before battle, you may <b>REPLACE</b> up to 3 cards. That Ballista costs more than we will ever have: send it back.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false
          }
        ]
      },
      // Turn 1, the player acts first
      {
        id: 1,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup() {},
        teardown(ctx) {
          ctx.meta.stopWaitingForRead?.();
          highlight(ctx, null);
        },
        // the hover moves on
        solveCondition: () => false,
        validateInput: () => ({
          isValid: false,
          reason: `${isTouchDevice ? 'Hold' : 'Hover'} the Location of the left battlefield to read it.`
        }),
        textBoxes: [
          {
            text: `This time the battlefields have special effects. <b>${isTouchDevice ? 'HOLD' : 'HOVER'}</b> the Location of the left battlefield to read it.`,
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, locationOnBoardElement(ctx, LEFT));
              ctx.meta.stopWaitingForRead = onCardOnBoardRead(
                ctx,
                ctx => locationOf(ctx, LEFT),
                () => {
                  void ctx.next();
                }
              );
            }
          }
        ]
      },
      // the rest of turn 1, played freely against a Kaleos who only scores
      {
        id: 2,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          ctx.objective.show(
            ctx.retryCount > 0
              ? `${FIRST_TURN_OBJECTIVE}. Hint: ${FIRST_TURN_HINT}`
              : FIRST_TURN_OBJECTIVE
          );
        },
        teardown: stopKaleos,
        solveCondition: ctx => hasMoreInfluenceWhenTurnEnded(ctx, 'any'),
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        validateInput: validateKeepingRegalia,
        textBoxes: [
          {
            text: 'Moonlit Pass: soldiers there have +1 influence. A Location works for both sides. On the right, his Xaan Gardens shield ready soldiers from attacks.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              // he gathers in his Gardens, on the right
              startGentleKaleos(
                ctx,
                id =>
                  id === 'tutorial-xaan-initiate' ||
                  id === 'tutorial-xaan-sentry',
                [RIGHT]
              );
            }
          },
          {
            // shown right away after a retry
            text: 'He will gather in his Gardens. Play, move, score as you see fit, Commander: win at least one battlefield this turn.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true
          }
        ]
      },
      // Turn 2, Kaleos acts first. The Locations have rotated
      {
        id: 3,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          ctx.objective.hide();
          startGentleKaleos(ctx, id => id !== KALEOS_XAAN, [RIGHT]);
        },
        teardown(ctx) {
          stopKaleos(ctx);
          highlight(ctx, null);
        },
        solveCondition(ctx) {
          return regalia(ctx).location === CARD_LOCATIONS.BASE;
        },
        validateInput(input, ctx) {
          return validatePlayingCard(
            regalia(ctx),
            input,
            ctx,
            getEmptyBaseSpaces(ctx)
          );
        },
        textBoxes: [
          {
            text: 'The ground shifted! Every turn the right Location leaves, the left one slides right, and a new one comes in on the left.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true
          },
          {
            text: 'Our soldiers stay put, but the ground under them changes. Plan a turn ahead.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true
          },
          {
            text: 'This Mistveil Marsh came from his <b>LOCATION DECK</b>: whoever scores there draws a card. When you build a deck, you choose 4 Locations for it.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            onEnter(ctx) {
              highlight(ctx, locationOnBoardElement(ctx, LEFT));
            }
          },
          {
            text: 'Now, a gift from the forges. <b>PLAY</b> the Arclyte Regalia: an <b>ARTIFACT</b> stays in our Base and empowers a soldier.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => cardInHandElement(ctx, regalia(ctx)),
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
        setup(ctx) {
          startGentleKaleos(ctx, id => id !== KALEOS_XAAN, [RIGHT]);
        },
        teardown(ctx) {
          stopKaleos(ctx);
          highlight(ctx, null);
        },
        solveCondition: isRegaliaUsed,
        validateInput: validateUsingRegalia,
        textBoxes: [
          {
            text: `${isTouchDevice ? 'Tap' : 'Hover'} the Regalia and <b>EMPOWER</b> a soldier: +1 influence, +1 attack this turn. It works once per turn, costs 1 durability, and breaks at 0. It is <b>INSTANT</b>: you act again right after.`,
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            onEnter(ctx) {
              highlight(ctx, cardOnBoardElement(ctx, regalia(ctx)));
            }
          }
        ]
      },
      // the rest of turn 2: Argeon joins the Reserve, for turn 3
      {
        id: 5,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          startGentleKaleos(ctx, id => id !== KALEOS_XAAN, [RIGHT]);
        },
        teardown(ctx) {
          stopKaleos(ctx);
          highlight(ctx, null);
        },
        // the next turn's replace is answered in this step
        solveCondition: hasTurnStarted(3),
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'Enough games, Highmane. Tomorrow I take the field myself.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            async onEnter(ctx) {
              // in the first box: it runs as the step starts, even if the player never clicks Next
              await ctx.script('addCardToReserve', {
                playerId: ctx.game.playerSystem.player1.id,
                blueprintId: 'tutorial-argeon-highmane'
              });
            }
          },
          {
            text: 'Then so will you, Commander. You wait in our <b>RESERVE</b>, and join the hand next turn.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            hideDuringOpponentInitiative: true,
            onEnter(ctx) {
              highlight(
                ctx,
                ctx.client.ui.DOMSelectors.reserveZone(
                  ctx.game.playerSystem.player1.id
                ).element
              );
            }
          },
          {
            text: 'Finish this turn as you see fit.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true,
            onEnter(ctx) {
              // free play: nothing dims the board
              highlight(ctx, null);
            }
          }
        ]
      },
      // Turn 3, the player acts first: Argeon takes the field
      {
        id: 6,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        setup(ctx) {
          // his On Enter resolves after the input that plays him ends: move on once the game is done with it
          goToNextStepOn(ctx, callback =>
            ctx.game.on(GAME_EVENTS.FLUSHED, async () => {
              if (argeon(ctx)?.isOnBoard) callback();
            })
          );
        },
        teardown(ctx) {
          highlight(ctx, null);
        },
        solveCondition: () => false,
        validateInput(input, ctx) {
          return validatePlayingCard(
            argeon(ctx)!,
            input,
            ctx,
            getEmptyBaseSpaces(ctx)
          );
        },
        textBoxes: [
          {
            text: 'Our Sunforge Arena came in on the left: soldiers there have +1 attack.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              highlight(ctx, locationOnBoardElement(ctx, LEFT));
            }
          },
          {
            text: 'Commander, it is time you took the field. <b>PLAY</b> Argeon Highmane: when he enters, every other soldier of ours has +1 influence this turn.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            onEnter(ctx) {
              highlight(ctx, null);
            },
            gesture: {
              from: ctx => {
                const card = argeon(ctx);
                return card ? cardInHandElement(ctx, card) : null;
              },
              to: emptyBaseSpaceElement
            }
          }
        ]
      },
      // the rest of the match, against the tutorial AI
      {
        id: 7,
        canRetry: () => true,
        meta: {},
        setup(ctx) {
          startGoal(ctx);
          ctx.objective.show(matchObjective(ctx));
        },
        teardown: stopKaleos,
        // winning the game ends the mission
        solveCondition: () => false,
        failedCondition: hasLostGame,
        validateInput: () => ({ isValid: true }),
        textBoxes: [
          {
            text: 'So the lion leaves his den. Then I take the field too, and my blade finds the weary.',
            speaker: SPEAKERS.kaleos,
            anchor: KALEOS_CORNER,
            canManuallyAdvance: true,
            onEnter(ctx) {
              // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
              ctx.meta.stopOpponentAi = startTutorialAi(ctx, {
                profiles: {
                  'tutorial-executioner': TUTORIAL_AI_PROFILES.hunter,
                  'tutorial-kaleos-warden': TUTORIAL_AI_PROFILES.scorer,
                  'tutorial-xaan-initiate': TUTORIAL_AI_PROFILES.skirmisher,
                  'tutorial-xaan-sentry': TUTORIAL_AI_PROFILES.scorer
                }
              });
            }
          },
          {
            // shown right away after a retry
            text: 'First to <b>7 VICTORY POINTS</b> wins. If no one gets there, whoever leads after turn 8 wins. The field is yours, Commander.',
            speaker: SPEAKERS.lieutenant,
            anchor: LIEUTENANT_CORNER,
            canManuallyAdvance: false,
            advanceCondition: () => false,
            hideDuringOpponentInitiative: true
          }
        ]
      }
    ]
  }
};
