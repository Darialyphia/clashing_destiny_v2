import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { UserId } from '../../users/entities/user.entity';
import { FRIEND_MESSAGE_MAX_LENGTH } from '../conversation';
import type { FriendMessageRepository } from '../repositories/friendMessage.repository';
import type { FriendRequestRepository } from '../repositories/friendRequest.repository';

export type SendFriendMessageInput = {
  friendId: UserId;
  text: string;
};

export type SendFriendMessageOutput = {
  success: boolean;
};

export class SendFriendMessageUseCase
  implements UseCase<SendFriendMessageInput, SendFriendMessageOutput>
{
  static INJECTION_KEY = 'sendFriendMessageUseCase' as const;

  constructor(
    private ctx: {
      friendRequestRepo: FriendRequestRepository;
      friendMessageRepo: FriendMessageRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: SendFriendMessageInput): Promise<SendFriendMessageOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const text = input.text.trim();
    if (!text) {
      throw new AppError('Message cannot be empty');
    }
    if (text.length > FRIEND_MESSAGE_MAX_LENGTH) {
      throw new AppError(
        `Message cannot be longer than ${FRIEND_MESSAGE_MAX_LENGTH} characters`
      );
    }

    const areFriends = await this.ctx.friendRequestRepo.areFriends(
      session.userId,
      input.friendId
    );
    if (!areFriends) {
      throw new AppError('You can only send messages to your friends');
    }

    await this.ctx.friendMessageRepo.create({
      authorId: session.userId,
      recipientId: input.friendId,
      text
    });

    return { success: true };
  }
}
