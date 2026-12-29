import type { Id } from '../../_generated/dataModel';
import type { UseCase } from '../../usecase';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import type { CardDesign } from '../contest.schemas';
import type { ContestReadRepository } from '../repositories/contest.repository';
import type { ContestSubmissionReadRepository } from '../repositories/contestSubmission.repository';

export type ContestSubmission = {
  id: Id<'contestSubmissions'>;
  card: CardDesign;
  author: { username: string; slug: string };
};

/** The cards of the current contest, the oldest first. */
export class GetContestSubmissionsUseCase implements UseCase<never, ContestSubmission[]> {
  static INJECTION_KEY = 'getContestSubmissionsUseCase' as const;

  constructor(
    private ctx: {
      contestReadRepo: ContestReadRepository;
      contestSubmissionReadRepo: ContestSubmissionReadRepository;
      userReadRepo: UserReadRepository;
    }
  ) {}

  async execute(): Promise<ContestSubmission[]> {
    const contest = await this.ctx.contestReadRepo.getCurrent();
    if (!contest) return [];

    const submissions = await this.ctx.contestSubmissionReadRepo.getVisible(contest._id);
    const authors = await Promise.all(
      submissions.map(({ authorId }) => this.ctx.userReadRepo.getById(authorId))
    );

    return submissions.flatMap(({ _id, card }, index) => {
      const author = authors[index];
      // the submission of a deleted account is about to be erased
      if (!author || author.deletedAt !== undefined) return [];
      return [
        { id: _id, card, author: { username: author.username, slug: author.slug } }
      ];
    });
  }
}
