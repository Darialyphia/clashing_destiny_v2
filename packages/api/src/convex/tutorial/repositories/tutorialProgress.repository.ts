import type { Doc } from '../../_generated/dataModel';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';

export type TutorialProgressDoc = Doc<'tutorialProgress'>;

export class TutorialProgressReadRepository {
  static INJECTION_KEY = 'tutorialProgressReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  async getByUserId(userId: UserId): Promise<TutorialProgressDoc | null> {
    return this.ctx.db
      .query('tutorialProgress')
      .withIndex('by_user_id', q => q.eq('userId', userId))
      .unique();
  }
}

export class TutorialProgressRepository {
  static INJECTION_KEY = 'tutorialProgressRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  async getByUserId(userId: UserId): Promise<TutorialProgressDoc | null> {
    return this.ctx.db
      .query('tutorialProgress')
      .withIndex('by_user_id', q => q.eq('userId', userId))
      .unique();
  }

  /**
   * Adds missions to the account's completed missions, creating its progress if needed.
   * Missions already completed are left as they are.
   */
  async addCompletedMissions(userId: UserId, missionIds: readonly string[]) {
    const existing = await this.getByUserId(userId);
    const current = existing?.completedMissionIds ?? [];
    const completedMissionIds = [...new Set([...current, ...missionIds])];

    if (!existing) {
      return this.ctx.db.insert('tutorialProgress', { userId, completedMissionIds });
    }

    if (completedMissionIds.length !== current.length) {
      await this.ctx.db.patch(existing._id, { completedMissionIds });
    }
    return existing._id;
  }
}
