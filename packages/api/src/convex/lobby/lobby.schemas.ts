import { defineTable } from 'convex/server';
import { v, type Validator } from 'convex/values';
import {
  LOBBY_STATUS,
  LOBBY_USER_ROLES,
  LOBBY_VISIBILITY,
  type LobbyVisibility,
  type LobbyStatus,
  type LobbyUserRole
} from './lobby.constants';

export const LOBBY_STATUS_VALIDATOR = v.union(
  v.literal(LOBBY_STATUS.ONGOING),
  v.literal(LOBBY_STATUS.CREATING_GAME),
  v.literal(LOBBY_STATUS.WAITING_FOR_PLAYERS)
) as Validator<LobbyStatus>;

export const LOBBY_USER_ROLE_VALIDATOR = v.union(
  v.literal(LOBBY_USER_ROLES.SPECTATOR),
  v.literal(LOBBY_USER_ROLES.PLAYER)
) as Validator<LobbyUserRole>;

export const LOBBY_VISIBILITY_VALIDATOR = v.union(
  v.literal(LOBBY_VISIBILITY.PUBLIC),
  v.literal(LOBBY_VISIBILITY.PRIVATE)
) as Validator<LobbyVisibility>;

export const lobbySchemas = {
  lobbies: defineTable({
    name: v.string(),
    ownerId: v.id('users'),
    gameId: v.optional(v.id('games')),
    password: v.optional(v.string()),
    // undefined means public, for lobbies created before visibility existed
    visibility: v.optional(LOBBY_VISIBILITY_VALIDATOR),
    status: LOBBY_STATUS_VALIDATOR,
    // never used, kept for lobbies created before lobbyMessages existed
    messages: v.optional(v.array(v.object({ author: v.string(), text: v.string() }))),
    options: v.object({
      disableTurnTimers: v.boolean(),
      teachingMode: v.boolean(),
      // undefined means disabled, for lobbies created before the option existed
      omniscientSpectators: v.optional(v.boolean())
    })
  })
    .index('by_owner_id', ['ownerId'])
    .index('by_game_id', ['gameId']),

  lobbyUsers: defineTable({
    userId: v.id('users'),
    deckId: v.optional(v.id('decks')),
    lobbyId: v.id('lobbies'),
    role: LOBBY_USER_ROLE_VALIDATOR
  })
    .index('by_lobby_id', ['lobbyId'])
    .index('by_user_id', ['userId'])
    .index('by_lobby_user', ['lobbyId', 'userId']),

  lobbyMessages: defineTable({
    lobbyId: v.id('lobbies'),
    authorId: v.id('users'),
    text: v.string()
  }).index('by_lobby_id', ['lobbyId'])
};
