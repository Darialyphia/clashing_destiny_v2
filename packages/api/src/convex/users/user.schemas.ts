import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const userSchemas = {
  users: defineTable({
    email: v.string(),
    username: v.string(),
    slug: v.string(),
    passwordHash: v.string(),
    mmr: v.number(),
    // Glicko-2 state behind mmr; optional because users created before it was stored don't have it
    mmrDeviation: v.optional(v.number()),
    mmrVolatility: v.optional(v.number()),
    // set when the account is deleted: the row is anonymised and kept for past games
    deletedAt: v.optional(v.number())
  })
    .index('by_username', ['username'])
    .index('by_slug', ['slug'])
    .index('by_email', ['email']),

  userSettings: defineTable({
    userId: v.id('users'),
    settings: v.any(),
    version: v.number()
  }).index('by_user_id', ['userId'])
};
