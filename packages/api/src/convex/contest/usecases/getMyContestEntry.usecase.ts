import type { Id } from '../../_generated/dataModel';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { CardDesign } from '../contest.schemas';
import type { ContestReadRepository } from '../repositories/contest.repository';
import type { ContestSubmissionReadRepository } from '../repositories/contestSubmission.repository';
import type { ContestVoteReadRepository } from '../repositories/contestVote.repository';

export type GetMyContestEntryOutput = {
  submission: {
    id: Id<'contestSubmissions'>;
    card: CardDesign;
    isHidden: boolean;
  } | null;
  /** the submissions the player voted for */
  votedIds: Id<'contestSubmissions'>[];
};

/** What the player did in the current contest. */
export class GetMyContestEntryUseCase implements UseCase<never, GetMyContestEntryOutput> {
  static INJECTION_KEY = 'getMyContestEntryUseCase' as const;

  constructor(
    private ctx: {
      contestReadRepo: ContestReadRepository;
      contestSubmissionReadRepo: ContestSubmissionReadRepository;
      contestVoteReadRepo: ContestVoteReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<GetMyContestEntryOutput> {
    const { userId } = ensureAuthenticated(this.ctx.session);
    const contest = await this.ctx.contestReadRepo.getCurrent();
    if (!contest) return { submission: null, votedIds: [] };

    const [submission, votes] = await Promise.all([
      this.ctx.contestSubmissionReadRepo.getByAuthor(userId, contest._id),
      this.ctx.contestVoteReadRepo.getByVoter(userId, contest._id)
    ]);

    return {
      submission: submission && {
        id: submission._id,
        card: submission.card,
        isHidden: submission.isHidden
      },
      votedIds: votes.map(({ submissionId }) => submissionId)
    };
  }
}
