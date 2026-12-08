import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { UserId } from '../../users/entities/user.entity';
import type { FriendRequestRepository } from '../repositories/friendRequest.repository';
import type { FriendlyChallengeRepository } from '../repositories/friendlyChallenge.repository';

export type RemoveFriendInput = {
  friendId: UserId;
};

export type RemoveFriendOutput = {
  success: boolean;
};

// the conversation between the two users is kept, so it reappears if they become friends again
export class RemoveFriendUseCase
  implements UseCase<RemoveFriendInput, RemoveFriendOutput>
{
  static INJECTION_KEY = 'removeFriendUseCase' as const;

  constructor(
    private ctx: {
      friendRequestRepo: FriendRequestRepository;
      friendlyChallengeRepo: FriendlyChallengeRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: RemoveFriendInput): Promise<RemoveFriendOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const friendRequest = await this.ctx.friendRequestRepo.getAcceptedBetween(
      session.userId,
      input.friendId
    );
    if (!friendRequest) {
      throw new AppError('This user is not in your friends list');
    }

    await this.ctx.friendRequestRepo.delete(friendRequest.id);

    const pendingChallenges =
      await this.ctx.friendlyChallengeRepo.getPendingBetweenUsersInEitherDirection(
        session.userId,
        input.friendId
      );
    await Promise.all(
      pendingChallenges.map(challenge =>
        this.ctx.friendlyChallengeRepo.delete(challenge.id)
      )
    );

    return { success: true };
  }
}
