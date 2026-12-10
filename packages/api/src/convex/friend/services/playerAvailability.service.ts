import type { UserId } from '../../users/entities/user.entity';
import type { LobbyUserRepository } from '../../lobby/repositories/lobbyUser.repository';
import type { MatchmakingUserRepository } from '../../matchmaking/repositories/matchmakingUser.repository';
import type { GamePlayerRepository } from '../../game/repositories/gamePlayer.repository';
import type { DatabaseWriter } from '../../_generated/server';
import { LIVE_GAME_STATUSES } from '../../game/game.constants';

/**
 * A player is busy while they are in a lobby, in the matchmaking queue or in a live game.
 * A busy player can't send or take part in a friendly challenge.
 */
export class PlayerAvailabilityService {
  static INJECTION_KEY = 'playerAvailabilityService' as const;

  constructor(
    private ctx: {
      db: DatabaseWriter;
      lobbyUserRepo: LobbyUserRepository;
      matchmakingUserRepo: MatchmakingUserRepository;
      gamePlayerRepo: GamePlayerRepository;
    }
  ) {}

  async isBusy(userId: UserId) {
    const lobbyUsers = await this.ctx.lobbyUserRepo.getByUserId(userId);
    if (lobbyUsers.length > 0) return true;

    const matchmakingUser = await this.ctx.matchmakingUserRepo.byUserId(userId);
    if (matchmakingUser) return true;

    return this.isInGame(userId);
  }

  async isInGame(userId: UserId) {
    const latestGamePlayer = await this.ctx.gamePlayerRepo.byUserId(userId);
    if (!latestGamePlayer) return false;

    const game = await this.ctx.db.get(latestGamePlayer.gameId);

    return !!game && LIVE_GAME_STATUSES.includes(game.status);
  }
}
