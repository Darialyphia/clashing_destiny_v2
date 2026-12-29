import type { Id } from '../_generated/dataModel';
import type { RateLimit } from '../utils/rateLimit';

export const FRIEND_MESSAGE_MAX_LENGTH = 500;

// for each player in each conversation, emotes included
export const FRIEND_MESSAGE_RATE_LIMIT: RateLimit = { count: 8, windowMs: 10_000 };

export type ConversationKey = {
  user1Id: Id<'users'>;
  user2Id: Id<'users'>;
};

// a conversation belongs to a pair of users, regardless of who wrote first
export const toConversationKey = (
  userIdA: Id<'users'>,
  userIdB: Id<'users'>
): ConversationKey => {
  return userIdA < userIdB
    ? { user1Id: userIdA, user2Id: userIdB }
    : { user1Id: userIdB, user2Id: userIdA };
};
