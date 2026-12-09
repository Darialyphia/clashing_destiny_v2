import { defineTable } from 'convex/server';
import { v, type Validator } from 'convex/values';
import { GAME_OVER_REASONS, type GameOverReason } from '@game/engine/src/game/game.enums';
import { GAME_STATUS, GAME_TYPES, type GameStatus, type GameType } from './game.constants';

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
      teachingMode: v.boolean()
    })
  }).index('by_status', ['status']),

  gamePlayers: defineTable({
    userId: v.id('users'),
    deckId: v.id('decks'),
    gameId: v.id('games'),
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
    .index('by_game_id', ['gameId'])
};
