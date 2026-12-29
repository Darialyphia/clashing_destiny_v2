import type { Id } from '../../_generated/dataModel';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { DomainError } from '../../utils/error';
import { CONTEST_STATES, CONTEST_VOTES_PER_PLAYER } from '../contest.constants';
import type { ContestReadRepository } from '../repositories/contest.repository';
import type { ContestSubmissionReadRepository } from '../repositories/contestSubmission.repository';
import type {
  ContestVoteReadRepository,
  ContestVoteRepository
} from '../repositories/contestVote.repository';

export type VoteForSubmissionInput = {
  submissionId: Id<'contestSubmissions'>;
  /** false takes the vote back */
  isVoted: boolean;
};

export class VoteForSubmissionUseCase
  implements UseCase<VoteForSubmissionInput, { success: true }>
{
  static INJECTION_KEY = 'voteForSubmissionUseCase' as const;

  constructor(
    private ctx: {
      contestReadRepo: ContestReadRepository;
      contestSubmissionReadRepo: ContestSubmissionReadRepository;
      contestVoteReadRepo: ContestVoteReadRepository;
      contestVoteRepo: ContestVoteRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute({ submissionId, isVoted }: VoteForSubmissionInput) {
    const { userId } = ensureAuthenticated(this.ctx.session);
    const contest = await this.ctx.contestReadRepo.getCurrent();
    if (contest?.state !== CONTEST_STATES.JUDGING) {
      throw new DomainError('The vote isn’t open');
    }

    const votes = await this.ctx.contestVoteReadRepo.getByVoter(userId, contest._id);
    const vote = votes.find(vote => vote.submissionId === submissionId);
    if (!isVoted) {
      if (vote) await this.ctx.contestVoteRepo.delete(vote._id);
      return { success: true } as const;
    }
    if (vote) return { success: true } as const;

    const submission = await this.ctx.contestSubmissionReadRepo.getById(submissionId);
    if (!submission || submission.isHidden || submission.contestId !== contest._id) {
      throw new DomainError('This card isn’t in the contest anymore');
    }
    if (submission.authorId === userId) {
      throw new DomainError('You can’t vote for your own card');
    }
    if ((await this.countVisible(votes)) >= CONTEST_VOTES_PER_PLAYER) {
      throw new DomainError(`You already voted for ${CONTEST_VOTES_PER_PLAYER} cards`);
    }

    await this.ctx.contestVoteRepo.create({
      contestId: contest._id,
      voterId: userId,
      submissionId
    });
    return { success: true } as const;
  }

  // a vote for a card that was removed from the contest can be given to another one
  private async countVisible(votes: { submissionId: Id<'contestSubmissions'> }[]) {
    const submissions = await Promise.all(
      votes.map(vote => this.ctx.contestSubmissionReadRepo.getById(vote.submissionId))
    );
    return submissions.filter(submission => submission && !submission.isHidden).length;
  }
}
