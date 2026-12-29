import type { Id } from '../../_generated/dataModel';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';
import type { CardDesign } from '../contest.schemas';

export class ContestSubmissionReadRepository {
  static INJECTION_KEY = 'contestSubmissionReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  async getById(id: Id<'contestSubmissions'>) {
    return this.ctx.db.get(id);
  }

  /** Without the ones hidden by the moderators. */
  async getVisible(contestId: Id<'contests'>) {
    const submissions = await this.ctx.db
      .query('contestSubmissions')
      .withIndex('by_contest_id', q => q.eq('contestId', contestId))
      .collect();

    return submissions.filter(({ isHidden }) => !isHidden);
  }

  async getByAuthor(authorId: UserId, contestId: Id<'contests'>) {
    return this.ctx.db
      .query('contestSubmissions')
      .withIndex('by_author_id_contest_id', q =>
        q.eq('authorId', authorId).eq('contestId', contestId)
      )
      .unique();
  }
}

export class ContestSubmissionRepository {
  static INJECTION_KEY = 'contestSubmissionRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  async create(input: { contestId: Id<'contests'>; authorId: UserId; card: CardDesign }) {
    return this.ctx.db.insert('contestSubmissions', { ...input, isHidden: false });
  }

  async updateCard(id: Id<'contestSubmissions'>, card: CardDesign) {
    await this.ctx.db.patch(id, { card });
  }
}
