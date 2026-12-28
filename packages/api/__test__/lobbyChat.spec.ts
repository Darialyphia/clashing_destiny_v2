import { describe, expect, it } from 'vitest';
import type { UserId } from '../src/convex/users/entities/user.entity';
import {
  isSendingTooFast,
  LOBBY_MESSAGE_RATE_LIMIT
} from '../src/convex/lobby/lobbyChat';

const ALICE = 'alice' as UserId;
const BOB = 'bob' as UserId;
const NOW = 1_000_000;
const { count, windowMs } = LOBBY_MESSAGE_RATE_LIMIT;

const messagesFrom = (authorId: UserId, amount: number, sentAt = NOW) =>
  Array.from({ length: amount }, () => ({ authorId, _creationTime: sentAt }));

describe('lobby chat rate limit', () => {
  it('stops a user who sent too many messages in the time window', () => {
    expect(isSendingTooFast(messagesFrom(ALICE, count - 1), ALICE, NOW)).toBe(false);
    expect(isSendingTooFast(messagesFrom(ALICE, count), ALICE, NOW)).toBe(true);
  });

  it('ignores messages older than the time window', () => {
    const messages = messagesFrom(ALICE, count, NOW - windowMs);
    expect(isSendingTooFast(messages, ALICE, NOW)).toBe(false);
  });

  it("doesn't count the messages of other users", () => {
    expect(isSendingTooFast(messagesFrom(BOB, count), ALICE, NOW)).toBe(false);
  });
});
