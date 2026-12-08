import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { FriendlyChallengeId } from '../entities/friendlyChallenge.entity';
import type { FriendlyChallengeRepository } from '../repositories/friendlyChallenge.repository';

export type AcknowledgeDeclinedChallengeInput = {
  challengeId: FriendlyChallengeId;
};

export type AcknowledgeDeclinedChallengeOutput = {
  success: boolean;
};

// a declined challenge is kept until its challenger has been told about it
export class AcknowledgeDeclinedChallengeUseCase
  implements
    UseCase<AcknowledgeDeclinedChallengeInput, AcknowledgeDeclinedChallengeOutput>
{
  static INJECTION_KEY = 'acknowledgeDeclinedChallengeUseCase' as const;

  constructor(
    private ctx: {
      friendlyChallengeRepo: FriendlyChallengeRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(
    input: AcknowledgeDeclinedChallengeInput
  ): Promise<AcknowledgeDeclinedChallengeOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const challenge = await this.ctx.friendlyChallengeRepo.getById(input.challengeId);
    if (!challenge) return { success: true };

    if (!challenge.canAcknowledgeDecline(session.userId)) {
      throw new AppError('You cannot acknowledge this challenge');
    }

    await this.ctx.friendlyChallengeRepo.delete(challenge.id);

    return { success: true };
  }
}
