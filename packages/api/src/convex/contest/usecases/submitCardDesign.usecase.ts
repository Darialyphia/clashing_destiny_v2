import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { DomainError } from '../../utils/error';
import { parseCardDesign } from '../cardDesign';
import { CONTEST_STATES } from '../contest.constants';
import type { CardDesign } from '../contest.schemas';
import type { ContestReadRepository } from '../repositories/contest.repository';
import type {
  ContestSubmissionReadRepository,
  ContestSubmissionRepository
} from '../repositories/contestSubmission.repository';

export type SubmitCardDesignInput = { card: CardDesign };

/** A player has one card per contest: submitting again replaces it. */
export class SubmitCardDesignUseCase
  implements UseCase<SubmitCardDesignInput, { success: true }>
{
  static INJECTION_KEY = 'submitCardDesignUseCase' as const;

  constructor(
    private ctx: {
      contestReadRepo: ContestReadRepository;
      contestSubmissionReadRepo: ContestSubmissionReadRepository;
      contestSubmissionRepo: ContestSubmissionRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: SubmitCardDesignInput) {
    const { userId } = ensureAuthenticated(this.ctx.session);
    const contest = await this.ctx.contestReadRepo.getCurrent();
    if (contest?.state !== CONTEST_STATES.SUBMITTING) {
      throw new DomainError('The contest doesn’t accept cards at the moment');
    }

    const card = parseCardDesign(input.card);
    const submission = await this.ctx.contestSubmissionReadRepo.getByAuthor(
      userId,
      contest._id
    );
    if (submission) {
      await this.ctx.contestSubmissionRepo.updateCard(submission._id, card);
    } else {
      await this.ctx.contestSubmissionRepo.create({
        contestId: contest._id,
        authorId: userId,
        card
      });
    }

    return { success: true } as const;
  }
}
