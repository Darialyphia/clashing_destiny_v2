import type { Id } from '../../_generated/dataModel';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';

export class ContestVoteReadRepository {
  static INJECTION_KEY = 'contestVoteReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  async getByContest(contestId: Id<'contests'>) {
    return this.ctx.db
      .query('contestVotes')
      .withIndex('by_contest_id', q => q.eq('contestId', contestId))
      .collect();
  }

  async getByVoter(voterId: UserId, contestId: Id<'contests'>) {
    return this.ctx.db
      .query('contestVotes')
      .withIndex('by_voter_id_contest_id', q =>
        q.eq('voterId', voterId).eq('contestId', contestId)
      )
      .collect();
  }
}

export class ContestVoteRepository {
  static INJECTION_KEY = 'contestVoteRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  async create(input: {
    contestId: Id<'contests'>;
    voterId: UserId;
    submissionId: Id<'contestSubmissions'>;
  }) {
    return this.ctx.db.insert('contestVotes', input);
  }

  async delete(id: Id<'contestVotes'>) {
    await this.ctx.db.delete(id);
  }
}
