import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { UserRepository } from '../../users/repositories/user.repository';
import { AppError } from '../../utils/error';
import { FRIEND_REQUEST_STATUS } from '../friend.constants';
import type { FriendlyChallengeRepository } from '../repositories/friendlyChallenge.repository';
import type { FriendRequestRepository } from '../repositories/friendRequest.repository';
import type { PlayerBlockRepository } from '../repositories/playerBlock.repository';

export type BlockPlayerInput = {
  userId: UserId;
};

export type BlockPlayerOutput = {
  success: boolean;
};

export class BlockPlayerUseCase implements UseCase<BlockPlayerInput, BlockPlayerOutput> {
  static INJECTION_KEY = 'blockPlayerUseCase' as const;

  constructor(
    private ctx: {
      playerBlockRepo: PlayerBlockRepository;
      friendRequestRepo: FriendRequestRepository;
      friendlyChallengeRepo: FriendlyChallengeRepository;
      userRepo: UserRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: BlockPlayerInput): Promise<BlockPlayerOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    if (session.userId === input.userId) {
      throw new AppError("You can't block yourself");
    }

    const user = await this.ctx.userRepo.getById(input.userId);
    if (!user || user.isDeleted) throw new AppError('Player not found');

    if (await this.ctx.playerBlockRepo.hasBlocked(session.userId, user.id)) {
      return { success: true };
    }

    await this.ctx.playerBlockRepo.create({
      blockerId: session.userId,
      blockedId: user.id
    });
    await this.endFriendship(session.userId, user.id);
    await this.deletePendingChallenges(session.userId, user.id);

    return { success: true };
  }

  private async endFriendship(blockerId: UserId, blockedId: UserId) {
    // even when it is pending: the blocked player could still accept it
    const sent = await this.ctx.friendRequestRepo.getBySenderAndReceiver(
      blockerId,
      blockedId
    );
    if (sent) await this.ctx.friendRequestRepo.delete(sent.id);

    // a pending one is only hidden from the blocker, so that the blocked player can't tell:
    // sending it again still answers that it was already sent
    const received = await this.ctx.friendRequestRepo.getBySenderAndReceiver(
      blockedId,
      blockerId
    );
    if (received?.status === FRIEND_REQUEST_STATUS.ACCEPTED) {
      await this.ctx.friendRequestRepo.delete(received.id);
    }
  }

  private async deletePendingChallenges(blockerId: UserId, blockedId: UserId) {
    const challenges =
      await this.ctx.friendlyChallengeRepo.getPendingBetweenUsersInEitherDirection(
        blockerId,
        blockedId
      );
    await Promise.all(
      challenges.map(challenge => this.ctx.friendlyChallengeRepo.delete(challenge.id))
    );
  }
}
