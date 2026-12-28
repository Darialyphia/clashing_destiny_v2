import type { Id } from '../../_generated/dataModel';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import type { LobbyId } from '../entities/lobby.entity';
import type { LobbyMessageReadRepository } from '../repositories/lobbyMessage.repository';
import type { LobbyUserReadRepository } from '../repositories/lobbyUser.repository';

export type GetLobbyMessagesInput = {
  lobbyId: LobbyId;
};

export type LobbyMessage = {
  id: Id<'lobbyMessages'>;
  authorId: UserId;
  authorName: string;
  text: string;
  sentAt: number;
};

// oldest messages first
export type GetLobbyMessagesOutput = LobbyMessage[];

export class GetLobbyMessagesUseCase
  implements UseCase<GetLobbyMessagesInput, GetLobbyMessagesOutput>
{
  static INJECTION_KEY = 'getLobbyMessagesUseCase' as const;

  constructor(
    private ctx: {
      lobbyUserReadRepo: LobbyUserReadRepository;
      lobbyMessageReadRepo: LobbyMessageReadRepository;
      userReadRepo: UserReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: GetLobbyMessagesInput): Promise<GetLobbyMessagesOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const lobbyUser = await this.ctx.lobbyUserReadRepo.getByLobbyAndUser(
      input.lobbyId,
      session.userId
    );
    // not an error: clients are still subscribed when they leave the lobby or when it closes
    if (!lobbyUser) return [];

    const messages = await this.ctx.lobbyMessageReadRepo.getByLobbyId(input.lobbyId);

    // authors may have left the lobby since
    const authorIds = [...new Set(messages.map(message => message.authorId))];
    const names = new Map(
      await Promise.all(
        authorIds.map(async id => {
          const user = await this.ctx.userReadRepo.getById(id);
          return [id, user?.username ?? 'Unknown User'] as const;
        })
      )
    );

    return messages.map(message => ({
      id: message._id,
      authorId: message.authorId,
      authorName: names.get(message.authorId)!,
      text: message.text,
      sentAt: message._creationTime
    }));
  }
}
