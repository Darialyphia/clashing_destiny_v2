import type { DatabaseReader } from '../../_generated/server';
import { CONTEST_STATES } from '../contest.constants';

export class ContestReadRepository {
  static INJECTION_KEY = 'contestReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  /** The one players see, null when there is none. */
  async getCurrent() {
    return this.ctx.db
      .query('contests')
      .order('desc')
      .filter(q => q.neq(q.field('state'), CONTEST_STATES.OFF))
      .first();
  }
}
