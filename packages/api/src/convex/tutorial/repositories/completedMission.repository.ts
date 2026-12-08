import type { Doc } from '../../_generated/dataModel';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';

export type CompletedMissionDoc = Doc<'completedMissions'>;

export class CompletedMissionReadRepository {
  static INJECTION_KEY = 'completedMissionReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  async getByUserId(userId: UserId): Promise<CompletedMissionDoc[]> {
    return this.ctx.db
      .query('completedMissions')
      .withIndex('by_user_id', q => q.eq('userId', userId))
      .collect();
  }
}

export class CompletedMissionRepository {
  static INJECTION_KEY = 'completedMissionRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  async getByUserIdAndMissionId(
    userId: UserId,
    missionId: string
  ): Promise<CompletedMissionDoc | null> {
    return this.ctx.db
      .query('completedMissions')
      .withIndex('by_user_id_mission_id', q =>
        q.eq('userId', userId).eq('missionId', missionId)
      )
      .unique();
  }

  async create(input: { userId: UserId; missionId: string }) {
    return this.ctx.db.insert('completedMissions', {
      ...input,
      completedAt: Date.now()
    });
  }
}
