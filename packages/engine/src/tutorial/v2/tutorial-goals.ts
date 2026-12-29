import type { Game } from '../../game/game';
import { CARD_LOCATIONS } from '../../card/card.enums';
import { GAME_PHASES } from '../../game/game.enums';
import { GAME_EVENTS } from '../../game/game.events';
import type { TutorialContext } from './tutorial';

/**
 * Checks shared by tutorial and puzzle steps, for their solveCondition and failedCondition.
 * "The player" is player 1, "the opponent" player 2.
 * Step conditions only run after an input, so goals that happen in the middle of one
 * (a turn's end, a card's destruction) are recorded when they happen, on each game the tutorial creates.
 * A retry rebuilds the game from inputs, so the record is rebuilt with it.
 */

export type BattlefieldZone =
  | typeof CARD_LOCATIONS.LEFT_BATTLEFIELD
  | typeof CARD_LOCATIONS.RIGHT_BATTLEFIELD;

export const BATTLEFIELD_ZONES: BattlefieldZone[] = [
  CARD_LOCATIONS.LEFT_BATTLEFIELD,
  CARD_LOCATIONS.RIGHT_BATTLEFIELD
];

type Influence = { player: number; opponent: number };

type EndedTurn = {
  // the game's elapsedTurns during that turn
  elapsedTurns: number;
  influence: Record<BattlefieldZone, Influence>;
};

type GoalRecord = {
  endedTurns: EndedTurn[];
  destroyedCardIds: Set<string>;
  // elapsedTurns when the step's goal started
  goalStartTurn: number | null;
};

const records = new WeakMap<Game, GoalRecord>();

const getRecord = (game: Game) => {
  const record = records.get(game);
  if (!record) {
    throw new Error(
      '[Tutorial goals] This game is not watched: only games created by a tutorial are.'
    );
  }
  return record;
};

const readInfluence = (game: Game, zone: BattlefieldZone): Influence => {
  const key =
    zone === CARD_LOCATIONS.LEFT_BATTLEFIELD ? 'leftBattlefield' : 'rightBattlefield';
  return {
    player: game.playerSystem.player1.boardSide[key].commandmentScore,
    opponent: game.playerSystem.player2.boardSide[key].commandmentScore
  };
};

/**
 * Records what the goals need on a game. The tutorial calls it on every game it creates,
 * before the game replays its history.
 */
export const watchGoals = (game: Game) => {
  const record: GoalRecord = {
    endedTurns: [],
    destroyedCardIds: new Set(),
    goalStartTurn: null
  };
  records.set(game, record);

  game.on(GAME_EVENTS.CARD_AFTER_DESTROY, async event => {
    record.destroyedCardIds.add(event.data.card.id);
  });

  // influence resets when the next turn starts, and a turn that ends the game never ends the turn:
  // read it as the end phase starts, before the battlefields are scored
  game.on(GAME_EVENTS.AFTER_CHANGE_PHASE, async event => {
    if (event.data.to.state !== GAME_PHASES.END) return;
    record.endedTurns.push({
      elapsedTurns: game.turnSystem.elapsedTurns,
      influence: Object.fromEntries(
        BATTLEFIELD_ZONES.map(zone => [zone, readInfluence(game, zone)])
      ) as EndedTurn['influence']
    });
  });
};

/**
 * Starts the step's goal: turn-based goals only count turns from now. Call it in the step's setup,
 * so a retry starts the goal again.
 */
export const startGoal = (ctx: TutorialContext) => {
  getRecord(ctx.game).goalStartTurn = ctx.game.turnSystem.elapsedTurns;
};

const getTurnsEndedSinceGoalStart = (ctx: TutorialContext) => {
  const record = getRecord(ctx.game);
  if (record.goalStartTurn === null) {
    throw new Error('[Tutorial goals] Call startGoal in the step setup first.');
  }
  return record.endedTurns.filter(turn => turn.elapsedTurns >= record.goalStartTurn!);
};

/**
 * Whether the player had more influence than the opponent when a turn ended, since the goal started.
 * `where` is a battlefield, 'any' battlefield, or 'both' at the end of the same turn.
 */
export const hasMoreInfluenceWhenTurnEnded = (
  ctx: TutorialContext,
  where: BattlefieldZone | 'any' | 'both'
) => {
  const isWon = (turn: EndedTurn, zone: BattlefieldZone) =>
    turn.influence[zone].player > turn.influence[zone].opponent;
  return getTurnsEndedSinceGoalStart(ctx).some(turn => {
    if (where === 'any') return BATTLEFIELD_ZONES.some(zone => isWon(turn, zone));
    if (where === 'both') return BATTLEFIELD_ZONES.every(zone => isWon(turn, zone));
    return isWon(turn, where);
  });
};

/** The influence of both sides when the last turn ended, since the goal started. */
export const getInfluenceWhenTurnEnded = (ctx: TutorialContext) =>
  getTurnsEndedSinceGoalStart(ctx).at(-1)?.influence ?? null;

// card ids come out the same on replay, so an id read before a retry still names the card
export const isCardDestroyed = (ctx: TutorialContext, cardId: string) =>
  getRecord(ctx.game).destroyedCardIds.has(cardId);

const isGameOver = (ctx: TutorialContext) =>
  ctx.game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END;

// a draw is not a win: the mission isn't won
export const hasWonGame = (ctx: TutorialContext) => {
  const { winners } = ctx.game.gamePhaseSystem;
  return (
    isGameOver(ctx) &&
    winners.length === 1 &&
    winners[0].equals(ctx.game.playerSystem.player1)
  );
};

// the game is over and the player didn't win it, a draw included
export const hasLostGame = (ctx: TutorialContext) => isGameOver(ctx) && !hasWonGame(ctx);

/**
 * The goal can't be reached anymore: `turns` turns ended since the goal started,
 * or the game ended without the player winning it. Use it as the failedCondition of
 * a one-turn puzzle (1, the default) or of a skirmish (its number of turns).
 * Step conditions check solveCondition first, so a turn that reaches the goal doesn't fail it.
 */
export const hasRunOutOfTurns = (ctx: TutorialContext, turns = 1) => {
  if (hasWonGame(ctx)) return false;
  if (hasLostGame(ctx)) return true;
  return getTurnsEndedSinceGoalStart(ctx).length >= turns;
};
