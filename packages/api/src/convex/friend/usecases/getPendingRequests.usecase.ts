import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { Id } from '../../_generated/dataModel';
import type { FriendRequestReadRepository } from '../repositories/friendRequest.repository';
import type { PlayerBlockReadRepository } from '../repositories/playerBlock.repository';
import type { UserReadRepository } from '../../users/repositories/user.repository';

export type GetPendingRequestsOutput = {
  id: Id<'friendRequests'>;
  seen: boolean;
  sender: {
    id: Id<'users'>;
    username: string;
    slug: string;
  };
}[];

export class GetPendingRequestsUseCase
  implements UseCase<never, GetPendingRequestsOutput>
{
  static INJECTION_KEY = 'getPendingRequestsUseCase' as const;

  constructor(
    private ctx: {
      friendRequestReadRepo: FriendRequestReadRepository;
      playerBlockReadRepo: PlayerBlockReadRepository;
      userReadRepo: UserReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<GetPendingRequestsOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const pendingRequests = await this.ctx.friendRequestReadRepo.getPendingByReceiverId(
      session.userId
    );

    const blocks = await this.ctx.playerBlockReadRepo.getByBlockerId(session.userId);
    const blockedIds = new Set(blocks.map(block => block.blockedId));
    const visibleRequests = pendingRequests.filter(
      request => !blockedIds.has(request.senderId)
    );

    const requestsWithSenderInfo = await Promise.all(
      visibleRequests.map(async request => {
        const sender = await this.ctx.userReadRepo.getById(request.senderId);

        return {
          id: request._id,
          seen: request.seen,
          sender: {
            id: request.senderId,
            username: sender!.username,
            slug: sender!.slug
          }
        };
      })
    );

    return requestsWithSenderInfo;
  }
}
