import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const tutorialSchemas = {
  // one row per account, listing the missions it has won or skipped
  tutorialProgress: defineTable({
    userId: v.id('users'),
    completedMissionIds: v.array(v.string())
  }).index('by_user_id', ['userId']),

  // Legacy: one row per completed mission, replaced by tutorialProgress.
  // Emptied by the migrateCompletedMissions migration; remove once it has run in production.
  completedMissions: defineTable({
    userId: v.id('users'),
    missionId: v.string(),
    completedAt: v.number()
  })
    .index('by_user_id', ['userId'])
    .index('by_user_id_mission_id', ['userId', 'missionId'])
};
