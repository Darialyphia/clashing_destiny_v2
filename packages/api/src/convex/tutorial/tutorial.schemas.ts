import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const tutorialSchemas = {
  // one row per mission an account has won or skipped
  completedMissions: defineTable({
    userId: v.id('users'),
    missionId: v.string(),
    completedAt: v.number()
  })
    .index('by_user_id', ['userId'])
    .index('by_user_id_mission_id', ['userId', 'missionId'])
};
