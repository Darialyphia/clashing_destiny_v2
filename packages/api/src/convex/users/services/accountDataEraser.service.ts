import type { DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../entities/user.entity';
import { ERASED_USER_ROWS } from '../accountDeletion';

// rows deleted per call, to stay well under a mutation's read and write limits
export const ACCOUNT_ERASURE_BATCH_SIZE = 500;

export class AccountDataEraser {
  static INJECTION_KEY = 'accountDataEraser' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  // deletes up to one batch of the user's rows; returns whether nothing is left to delete
  async eraseBatch(userId: UserId) {
    let budget = ACCOUNT_ERASURE_BATCH_SIZE;

    for (const { table, index, field } of ERASED_USER_ROWS) {
      // the tables, indexes and fields come from a list checked against the schema by a test,
      // which the query builder's types can't express for a list
      const rows = await this.ctx.db
        .query(table)
        .withIndex(index as any, (q: any) => q.eq(field, userId))
        .take(budget);

      for (const row of rows) {
        await this.ctx.db.delete(row._id);
      }

      budget -= rows.length;
      if (budget === 0) return false;
    }

    return true;
  }
}
