import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { UserId } from '../../users/entities/user.entity';
import { canUseEmote } from '../../cosmetic/emotes';
import type { OwnedCosmeticRepository } from '../../cosmetic/repositories/ownedCosmetic.repository';
import { isOverRateLimit } from '../../utils/rateLimit';
import { FRIEND_MESSAGE_MAX_LENGTH, FRIEND_MESSAGE_RATE_LIMIT } from '../conversation';
import type { FriendMessageRepository } from '../repositories/friendMessage.repository';
import type { FriendRequestRepository } from '../repositories/friendRequest.repository';

// an emote is a message of its own
export type SendFriendMessageInput = { friendId: UserId } & (
  | { text: string }
  | { emoteId: string }
);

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
      ownedCosmeticRepo: OwnedCosmeticRepository;
      session: AuthSession | null;
    }
  ) {}

  private async getContent(userId: UserId, input: SendFriendMessageInput) {
    if ('emoteId' in input) {
      const owned = await this.ctx.ownedCosmeticRepo.getByOwnerId(userId);
      if (!canUseEmote(input.emoteId, owned)) {
        throw new AppError('You do not have this emote');
      }
      return { text: '', emoteId: input.emoteId };
    }

    const text = input.text.trim();
    if (!text) {
      throw new AppError('Message cannot be empty');
    }
    if (text.length > FRIEND_MESSAGE_MAX_LENGTH) {
      throw new AppError(
        `Message cannot be longer than ${FRIEND_MESSAGE_MAX_LENGTH} characters`
      );
    }
    return { text };
  }

  async execute(input: SendFriendMessageInput): Promise<SendFriendMessageOutput> {
    const session = ensureAuthenticated(this.ctx.session);
    const content = await this.getContent(session.userId, input);

    const areFriends = await this.ctx.friendRequestRepo.areFriends(
      session.userId,
      input.friendId
    );
    if (!areFriends) {
      throw new AppError('You can only send messages to your friends');
    }

    const now = Date.now();
    const recent = await this.ctx.friendMessageRepo.getSentSince(
      session.userId,
      input.friendId,
      now - FRIEND_MESSAGE_RATE_LIMIT.windowMs
    );
    const sentAt = recent.map(message => message._creationTime);
    if (isOverRateLimit(sentAt, now, FRIEND_MESSAGE_RATE_LIMIT)) {
      throw new AppError('You are sending messages too fast. Wait a few seconds.');
    }

    await this.ctx.friendMessageRepo.create({
      authorId: session.userId,
      recipientId: input.friendId,
      ...content
    });

    return { success: true };
  }
}
