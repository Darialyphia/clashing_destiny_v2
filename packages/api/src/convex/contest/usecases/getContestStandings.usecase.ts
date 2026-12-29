import type { UseCase } from '../../usecase';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import { CONTEST_REWARDED_PLACES, CONTEST_STATES } from '../contest.constants';
import { rankSubmissions } from '../ranking';
import type { ContestReadRepository } from '../repositories/contest.repository';
import type { ContestSubmissionReadRepository } from '../repositories/contestSubmission.repository';
import type { ContestVoteReadRepository } from '../repositories/contestVote.repository';
import type { ContestSubmission } from './getContestSubmissions.usecase';

export type ContestStanding = ContestSubmission & {
  place: number;
  votes: number;
  /** has as many votes as another card, and wasn't given a place by hand */
  isTied: boolean;
};

type StandingsContext = {
  contestReadRepo: ContestReadRepository;
  contestSubmissionReadRepo: ContestSubmissionReadRepository;
  contestVoteReadRepo: ContestVoteReadRepository;
  userReadRepo: UserReadRepository;
};

/** Every card of the current contest with its votes, whatever its state: only for the moderators. */
export class GetContestStandingsUseCase implements UseCase<never, ContestStanding[]> {
  static INJECTION_KEY = 'getContestStandingsUseCase' as const;

  constructor(private ctx: StandingsContext) {}

  async execute(): Promise<ContestStanding[]> {
    const contest = await this.ctx.contestReadRepo.getCurrent();
    if (!contest) return [];

    const [submissions, votes] = await Promise.all([
      this.ctx.contestSubmissionReadRepo.getVisible(contest._id),
      this.ctx.contestVoteReadRepo.getByContest(contest._id)
    ]);
    const authors = await Promise.all(
      submissions.map(({ authorId }) => this.ctx.userReadRepo.getById(authorId))
    );
    const authorOf = new Map(
      authors.flatMap(author =>
        author && author.deletedAt === undefined ? [[author._id, author] as const] : []
      )
    );

    return rankSubmissions(
      submissions.filter(({ authorId }) => authorOf.has(authorId)),
      votes
    ).map(({ submission, votes, isTied }, index) => {
      const { username, slug } = authorOf.get(submission.authorId)!;
      return {
        id: submission._id,
        card: submission.card,
        author: { username, slug },
        place: index + 1,
        votes,
        isTied
      };
    });
  }
}

export type ContestResult = Omit<ContestStanding, 'isTied'>;

/** The rewarded cards, once the contest is finished: the votes are secret until then. */
export class GetContestResultsUseCase implements UseCase<never, ContestResult[]> {
  static INJECTION_KEY = 'getContestResultsUseCase' as const;

  constructor(
    private ctx: {
      contestReadRepo: ContestReadRepository;
      getContestStandingsUseCase: GetContestStandingsUseCase;
    }
  ) {}

  async execute(): Promise<ContestResult[]> {
    const contest = await this.ctx.contestReadRepo.getCurrent();
    if (contest?.state !== CONTEST_STATES.FINISHED) return [];

    const standings = await this.ctx.getContestStandingsUseCase.execute();
    return standings
      .slice(0, CONTEST_REWARDED_PLACES)
      .map(({ isTied: _, ...result }) => result);
  }
}
