import type { Id } from '../../_generated/dataModel';
import type { DatabaseWriter } from '../../_generated/server';
import { PASSWORD_RESET_TOKEN_LIFETIME_MS } from '../auth.constants';

export class PasswordResetTokenRepository {
  static INJECTION_KEY = 'passwordResetTokenRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  create(userId: Id<'users'>, tokenHash: string) {
    return this.ctx.db.insert('passwordResetTokens', { userId, tokenHash });
  }

  getByTokenHash(tokenHash: string) {
    return this.ctx.db
      .query('passwordResetTokens')
      .withIndex('by_token_hash', q => q.eq('tokenHash', tokenHash))
      .unique();
  }

  getLatestForUser(userId: Id<'users'>) {
    return this.ctx.db
      .query('passwordResetTokens')
      .withIndex('by_user', q => q.eq('userId', userId))
      .order('desc')
      .first();
  }

  async deleteAllForUser(userId: Id<'users'>) {
    const tokens = await this.ctx.db
      .query('passwordResetTokens')
      .withIndex('by_user', q => q.eq('userId', userId))
      .collect();
    await Promise.all(tokens.map(token => this.ctx.db.delete(token._id)));
  }

  async deleteExpired(now: number) {
    const expired = await this.ctx.db
      .query('passwordResetTokens')
      .withIndex('by_creation_time', q =>
        q.lt('_creationTime', now - PASSWORD_RESET_TOKEN_LIFETIME_MS)
      )
      .collect();
    await Promise.all(expired.map(token => this.ctx.db.delete(token._id)));
  }
}
