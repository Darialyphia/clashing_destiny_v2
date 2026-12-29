import type { Id } from '../_generated/dataModel';
import { isOverRateLimit } from '../utils/rateLimit';

export const LOBBY_MESSAGE_MAX_LENGTH = 300;

// older messages are deleted as new ones arrive
export const MAX_MESSAGES_PER_LOBBY = 100;

// at most this many messages per user in the time window
export const LOBBY_MESSAGE_RATE_LIMIT = { count: 5, windowMs: 10_000 };

export const isSendingTooFast = (
  messages: Array<{ authorId: Id<'users'>; _creationTime: number }>,
  authorId: Id<'users'>,
  now: number
) =>
  isOverRateLimit(
    messages
      .filter(message => message.authorId === authorId)
      .map(message => message._creationTime),
    now,
    LOBBY_MESSAGE_RATE_LIMIT
  );
