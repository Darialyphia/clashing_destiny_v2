import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { Id } from '../../_generated/dataModel';
import type { FriendlyChallengeMapper } from '../mappers/friendlyChallenge.mapper';
import type { FriendlyChallengeRepository } from '../repositories/friendlyChallenge.repository';
import type { FriendRequestRepository } from '../repositories/friendRequest.repository';
import type { PlayerAvailabilityService } from '../services/playerAvailability.service';

export type SendFriendlyChallengeRequestInput = {
  challengedUserId: Id<'users'>;
};

export type SendFriendlyChallengeRequestOutput = {
  challengeId: Id<'friendlyChallenges'>;
};

export class SendFriendlyChallengeRequestUseCase
  implements
    UseCase<SendFriendlyChallengeRequestInput, SendFriendlyChallengeRequestOutput>
{
  static INJECTION_KEY = 'sendFriendlyChallengeRequestUseCase' as const;

  constructor(
    private ctx: {
      friendlyChallengeRepo: FriendlyChallengeRepository;
      friendRequestRepo: FriendRequestRepository;
      friendlyChallengeMapper: FriendlyChallengeMapper;
      playerAvailabilityService: PlayerAvailabilityService;
      session: AuthSession | null;
    }
  ) {}

  async execute(
    input: SendFriendlyChallengeRequestInput
  ): Promise<SendFriendlyChallengeRequestOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    if (session.userId === input.challengedUserId) {
      throw new AppError('You cannot challenge yourself');
    }

    const areFriends = await this.ctx.friendRequestRepo.areFriends(
      session.userId,
      input.challengedUserId
    );

    if (!areFriends) {
      throw new AppError('You can only challenge users who are in your friends list');
    }

    const existingChallenges =
      await this.ctx.friendlyChallengeRepo.getPendingBetweenUsersInEitherDirection(
        session.userId,
        input.challengedUserId
      );

    if (existingChallenges.length > 0) {
      throw new AppError('You already have a pending challenge with this user');
    }

    if (await this.ctx.playerAvailabilityService.isBusy(session.userId)) {
      throw new AppError(
        'You cannot challenge a friend while in a lobby, in matchmaking or in a game'
      );
    }

    if (await this.ctx.playerAvailabilityService.isInGame(input.challengedUserId)) {
      throw new AppError('You cannot challenge a friend who is in a game');
    }

    // Create the friendly challenge
    const challengeId = await this.ctx.friendlyChallengeRepo.create({
      challengerId: session.userId,
      challengedId: input.challengedUserId,
      status: 'pending'
    });

    return { challengeId };
  }
}
