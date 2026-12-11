import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { GameId } from '../entities/game.entity';
import type {
  SpectatorAccess,
  SpectatorAccessService
} from '../services/spectatorAccess.service';

export type GetSpectatorAccessInput = {
  gameId: GameId;
  // the friend whose side the viewer wants to watch
  playerId?: UserId;
};

export type GetSpectatorAccessOutput = SpectatorAccess;

export class GetSpectatorAccessUseCase
  implements UseCase<GetSpectatorAccessInput, GetSpectatorAccessOutput>
{
  static INJECTION_KEY = 'getSpectatorAccessUseCase' as const;

  constructor(
    private ctx: {
      spectatorAccessService: SpectatorAccessService;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: GetSpectatorAccessInput): Promise<GetSpectatorAccessOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    return this.ctx.spectatorAccessService.check(
      session.userId,
      input.gameId,
      input.playerId
    );
  }
}
