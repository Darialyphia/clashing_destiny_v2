import type { PaginationOptions, PaginationResult } from 'convex/server';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { Id } from '../../_generated/dataModel';
import type { UserId } from '../../users/entities/user.entity';
import type { FriendMessageReadRepository } from '../repositories/friendMessage.repository';

export type GetConversationInput = {
  friendId: UserId;
  paginationOpts: PaginationOptions;
};

export type ConversationMessage = {
  id: Id<'friendMessages'>;
  authorId: UserId;
  // empty when the message is an emote
  text: string;
  // the emote may have been withdrawn since
  emoteId?: string;
  sentAt: number;
  readAt?: number;
};

// newest messages first
export type GetConversationOutput = PaginationResult<ConversationMessage>;

export class GetConversationUseCase
  implements UseCase<GetConversationInput, GetConversationOutput>
{
  static INJECTION_KEY = 'getConversationUseCase' as const;

  constructor(
    private ctx: {
      friendMessageReadRepo: FriendMessageReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: GetConversationInput): Promise<GetConversationOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const result = await this.ctx.friendMessageReadRepo.paginateConversation(
      session.userId,
      input.friendId,
      input.paginationOpts
    );

    return {
      ...result,
      page: result.page.map(message => ({
        id: message._id,
        authorId: message.authorId,
        text: message.text,
        emoteId: message.emoteId,
        sentAt: message._creationTime,
        readAt: message.readAt
      }))
    };
  }
}
