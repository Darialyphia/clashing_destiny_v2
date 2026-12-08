import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { FriendMessageRepository } from '../repositories/friendMessage.repository';

export type MarkConversationAsReadInput = {
  friendId: UserId;
};

export type MarkConversationAsReadOutput = {
  markedCount: number;
};

export class MarkConversationAsReadUseCase
  implements UseCase<MarkConversationAsReadInput, MarkConversationAsReadOutput>
{
  static INJECTION_KEY = 'markConversationAsReadUseCase' as const;

  constructor(
    private ctx: {
      friendMessageRepo: FriendMessageRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(
    input: MarkConversationAsReadInput
  ): Promise<MarkConversationAsReadOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const markedCount = await this.ctx.friendMessageRepo.markAsRead(
      session.userId,
      input.friendId
    );

    return { markedCount };
  }
}
