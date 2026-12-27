import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import { AppError } from '../../utils/error';
import type { LobbyId } from '../entities/lobby.entity';
import type { LobbyRepository } from '../repositories/lobby.repository';

export type UpdateLobbyOptionsInput = {
  lobbyId: LobbyId;
  options: {
    disableTurnTimers: boolean;
    teachingMode: boolean;
    omniscientSpectators?: boolean;
  };
};

export type UpdateLobbyOptionsOutput = {
  success: boolean;
};

export class UpdateLobbyOptionsUseCase {
  static INJECTION_KEY = 'updateLobbyOptionsUseCase' as const;

  constructor(private ctx: { lobbyRepo: LobbyRepository; session: AuthSession | null }) {}

  async execute(input: UpdateLobbyOptionsInput): Promise<UpdateLobbyOptionsOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const lobby = await this.ctx.lobbyRepo.getById(input.lobbyId);
    if (!lobby) {
      throw new AppError('Lobby not found');
    }

    if (!lobby.isOwner(session.userId)) {
      throw new AppError('Only the lobby owner can change the options');
    }

    lobby.updateOptions(input.options);
    await this.ctx.lobbyRepo.save(lobby);

    return { success: true };
  }
}
