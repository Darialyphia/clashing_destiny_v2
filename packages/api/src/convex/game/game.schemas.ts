import { defineTable } from 'convex/server';
import { v, type Validator } from 'convex/values';
import { GAME_OVER_REASONS, type GameOverReason } from '@game/engine/src/game/game.enums';
import { DECK_FACTION_VALIDATOR } from '../deck/deck.schemas';
import {
  GAME_RESULTS,
  GAME_STATUS,
  GAME_TYPES,
  type GameResult,
  type GameStatus,
  type GameType
} from './game.constants';

export const gamestatusValidator = v.union(
  v.literal(GAME_STATUS.CANCELLED),
  v.literal(GAME_STATUS.FINISHED),
  v.literal(GAME_STATUS.ONGOING),
  v.literal(GAME_STATUS.WAITING_FOR_PLAYERS),
  v.literal(GAME_STATUS.INITIALIZING)
) as Validator<GameStatus>;

export const gameTypeValidator = v.union(
  v.literal(GAME_TYPES.MATCHMAKING),
  v.literal(GAME_TYPES.LOBBY),
  v.literal(GAME_TYPES.FRIENDLY_CHALLENGE)
) as Validator<GameType>;

export const gameEndReasonValidator = v.union(
  v.literal(GAME_OVER_REASONS.VICTORY_POINTS),
  v.literal(GAME_OVER_REASONS.TURN_LIMIT),
  v.literal(GAME_OVER_REASONS.SURRENDER)
) as Validator<GameOverReason>;

export const gameResultValidator = v.union(
  v.literal(GAME_RESULTS.VICTORY),
  v.literal(GAME_RESULTS.DEFEAT),
  v.literal(GAME_RESULTS.DRAW)
) as Validator<GameResult>;

export const gameSchemas = {
  games: defineTable({
    seed: v.string(),
    status: gamestatusValidator,
    // optional because games created before it was recorded don't have it
    type: v.optional(gameTypeValidator),
    // turns completed when the game finished, reported by the game server
    elapsedTurns: v.optional(v.number()),
    // why the game ended, reported by the game server
    endReason: v.optional(gameEndReasonValidator),
    // the queue a matchmaking game was paired in
    matchmakingId: v.optional(v.id('matchmaking')),
    winnerId: v.optional(v.union(v.id('users'), v.null())),
    cancellationId: v.optional(v.id('_scheduled_functions')),
    options: v.object({
      disableTurnTimers: v.boolean(),
      teachingMode: v.boolean(),
      // undefined means disabled, for games created before the option existed
      omniscientSpectators: v.optional(v.boolean())
    })
  }).index('by_status', ['status']),

  gamePlayers: defineTable({
    userId: v.id('users'),
    deckId: v.id('decks'),
    gameId: v.id('games'),
    // the deck's faction when the game was created, as the deck can be edited or deleted later;
    // undefined for games created before it was recorded and for legacy decks without a faction
    factionId: v.optional(DECK_FACTION_VALIDATOR),
    // set once the game is finished
    result: v.optional(gameResultValidator),
    finishedAt: v.optional(v.number()),
    // set once a matchmaking game is rated
    mmrBefore: v.optional(v.number()),
    mmrAfter: v.optional(v.number()),
    // set once a matchmaking game is rewarded; matches the player's gold transactions for the game
    goldRewards: v.optional(
      v.object({
        victory: v.number(),
        participation: v.number(),
        dailyCapReached: v.boolean()
      })
    )
  })
    .index('by_user_id', ['userId'])
    // a player's finished games by date, for their profile; unfinished games sort before all others
    .index('by_user_id_finished_at', ['userId', 'finishedAt'])
    .index('by_game_id', ['gameId']),

  // the replay file of a finished game, uploaded by the game server
  gameReplays: defineTable({
    gameId: v.id('games'),
    storageId: v.id('_storage'),
    // the engine's ENGINE_VERSION that recorded it, in the semver format
    engineVersion: v.string()
  }).index('by_game_id', ['gameId'])
};
