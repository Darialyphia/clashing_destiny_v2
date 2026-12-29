import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const friendSchemas = {
  friendRequests: defineTable({
    senderId: v.id('users'),
    receiverId: v.id('users'),
    status: v.union(v.literal('pending'), v.literal('accepted'), v.literal('declined')),
    seen: v.boolean()
  })
    .index('by_user_id', ['receiverId', 'senderId'])
    .index('by_sender_id', ['senderId']),

  friendlyChallenges: defineTable({
    challengerId: v.id('users'),
    challengedId: v.id('users'),
    status: v.union(v.literal('pending'), v.literal('accepted'), v.literal('declined')),
    lobbyId: v.optional(v.id('lobbies'))
  })
    .index('by_challenger_id', ['challengerId'])
    .index('by_challenged_id', ['challengedId'])
    .index('by_user_id', ['challengerId', 'challengedId']),

  // a conversation belongs to a pair of users, stored in a fixed order (see toConversationKey)
  // so that it survives a friend removal
  friendMessages: defineTable({
    user1Id: v.id('users'),
    user2Id: v.id('users'),
    authorId: v.id('users'),
    // empty when the message is an emote
    text: v.string(),
    // not a union of the known ids: an emote can be withdrawn after it was sent
    emoteId: v.optional(v.string()),
    readAt: v.optional(v.number())
  })
    .index('by_conversation', ['user1Id', 'user2Id'])
    // with by_conversation, finds every conversation of a user, ie. to erase their account
    .index('by_user2', ['user2Id']),

  // one-way: each player has their own block list, and the blocked player is never told
  playerBlocks: defineTable({
    blockerId: v.id('users'),
    blockedId: v.id('users')
  })
    .index('by_blocker_id', ['blockerId', 'blockedId'])
    // finds the blocks against a user, ie. to erase their account
    .index('by_blocked_id', ['blockedId'])
};
