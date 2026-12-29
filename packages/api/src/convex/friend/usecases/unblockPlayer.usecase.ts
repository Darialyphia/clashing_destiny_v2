import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { FRIEND_REQUEST_STATUS } from '../friend.constants';
import type { FriendRequestRepository } from '../repositories/friendRequest.repository';
import type { PlayerBlockRepository } from '../repositories/playerBlock.repository';

export type UnblockPlayerInput = {
  userId: UserId;
};

export type UnblockPlayerOutput = {
  success: boolean;
};

export class UnblockPlayerUseCase
  implements UseCase<UnblockPlayerInput, UnblockPlayerOutput>
{
  static INJECTION_KEY = 'unblockPlayerUseCase' as const;

  constructor(
    private ctx: {
      playerBlockRepo: PlayerBlockRepository;
      friendRequestRepo: FriendRequestRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: UnblockPlayerInput): Promise<UnblockPlayerOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    if (!(await this.ctx.playerBlockRepo.hasBlocked(session.userId, input.userId))) {
      return { success: true };
    }

    await this.ctx.playerBlockRepo.delete(session.userId, input.userId);

    // the request hidden by the block never shows up, and the player is free to send a new one
    const hiddenRequest = await this.ctx.friendRequestRepo.getBySenderAndReceiver(
      input.userId,
      session.userId
    );
    if (hiddenRequest?.status === FRIEND_REQUEST_STATUS.PENDING) {
      await this.ctx.friendRequestRepo.delete(hiddenRequest.id);
    }

    return { success: true };
  }
}
