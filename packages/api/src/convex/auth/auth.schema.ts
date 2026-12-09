import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const authSchemas = {
  authSessions: defineTable({
    userId: v.id('users'),
    expirationTime: v.number(),
    lastVerifiedAt: v.number()
  }).index('userId', ['userId']),
  // only the hash of the token is stored; creation time sets its expiry and the request cooldown
  passwordResetTokens: defineTable({
    userId: v.id('users'),
    tokenHash: v.string()
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_user', ['userId'])
};
