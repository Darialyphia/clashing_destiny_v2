import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const tutorialSchemas = {
  // one row per account, listing the missions it has won or skipped
  tutorialProgress: defineTable({
    userId: v.id('users'),
    completedMissionIds: v.array(v.string())
  }).index('by_user_id', ['userId'])
};
