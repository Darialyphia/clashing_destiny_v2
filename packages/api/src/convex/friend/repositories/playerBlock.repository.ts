import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';

export class PlayerBlockReadRepository {
  static INJECTION_KEY = 'playerBlockReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  // most recent first
  async getByBlockerId(blockerId: UserId) {
    return this.ctx.db
      .query('playerBlocks')
      .withIndex('by_blocker_id', q => q.eq('blockerId', blockerId))
      .order('desc')
      .collect();
  }
}

export class PlayerBlockRepository {
  static INJECTION_KEY = 'playerBlockRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  private getBetween(blockerId: UserId, blockedId: UserId) {
    return this.ctx.db
      .query('playerBlocks')
      .withIndex('by_blocker_id', q =>
        q.eq('blockerId', blockerId).eq('blockedId', blockedId)
      )
      .unique();
  }

  async hasBlocked(blockerId: UserId, blockedId: UserId) {
    return !!(await this.getBetween(blockerId, blockedId));
  }

  async create(input: { blockerId: UserId; blockedId: UserId }) {
    return this.ctx.db.insert('playerBlocks', input);
  }

  async delete(blockerId: UserId, blockedId: UserId) {
    const block = await this.getBetween(blockerId, blockedId);
    if (block) await this.ctx.db.delete(block._id);
  }
}
