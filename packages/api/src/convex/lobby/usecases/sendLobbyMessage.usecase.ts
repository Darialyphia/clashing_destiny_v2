import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { LobbyId } from '../entities/lobby.entity';
import { isSendingTooFast, LOBBY_MESSAGE_MAX_LENGTH } from '../lobbyChat';
import type { LobbyMessageRepository } from '../repositories/lobbyMessage.repository';
import type { LobbyUserRepository } from '../repositories/lobbyUser.repository';

export type SendLobbyMessageInput = {
  lobbyId: LobbyId;
  text: string;
};

export type SendLobbyMessageOutput = {
  success: boolean;
};

export class SendLobbyMessageUseCase
  implements UseCase<SendLobbyMessageInput, SendLobbyMessageOutput>
{
  static INJECTION_KEY = 'sendLobbyMessageUseCase' as const;

  constructor(
    private ctx: {
      lobbyUserRepo: LobbyUserRepository;
      lobbyMessageRepo: LobbyMessageRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: SendLobbyMessageInput): Promise<SendLobbyMessageOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const text = input.text.trim();
    if (!text) {
      throw new AppError('Message cannot be empty');
    }
    if (text.length > LOBBY_MESSAGE_MAX_LENGTH) {
      throw new AppError(
        `Message cannot be longer than ${LOBBY_MESSAGE_MAX_LENGTH} characters`
      );
    }

    const lobbyUser = await this.ctx.lobbyUserRepo.getByLobbyAndUser(
      input.lobbyId,
      session.userId
    );
    if (!lobbyUser) {
      throw new AppError('You are not in this lobby');
    }

    const messages = await this.ctx.lobbyMessageRepo.getByLobbyId(input.lobbyId);
    if (isSendingTooFast(messages, session.userId, Date.now())) {
      throw new AppError('You are sending messages too fast. Wait a few seconds.');
    }

    await this.ctx.lobbyMessageRepo.create({
      lobbyId: input.lobbyId,
      authorId: session.userId,
      text
    });

    return { success: true };
  }
}
