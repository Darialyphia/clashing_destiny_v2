import type { UseCase } from '../../usecase';
import type { GameId } from '../entities/game.entity';
import type { GameReplayReadRepository } from '../repositories/gameReplay.repository';

export type GetGameReplayInput = {
  // from a link, so not necessarily a game id
  gameId: string;
};

// null when the game has no replay
export type GetGameReplayOutput = {
  gameId: GameId;
  // where to download the replay file from
  url: string;
  engineVersion: string;
} | null;

/**
 * Replays are public: anyone with the link can watch one, even without an account.
 */
export class GetGameReplayUseCase implements UseCase<GetGameReplayInput, GetGameReplayOutput> {
  static INJECTION_KEY = 'getGameReplayUseCase' as const;

  constructor(private ctx: { gameReplayReadRepo: GameReplayReadRepository }) {}

  async execute(input: GetGameReplayInput): Promise<GetGameReplayOutput> {
    const gameId = this.ctx.gameReplayReadRepo.normalizeGameId(input.gameId);
    if (!gameId) return null;

    const replay = await this.ctx.gameReplayReadRepo.getByGameId(gameId);
    if (!replay) return null;

    const url = await this.ctx.gameReplayReadRepo.getFileUrl(replay.storageId);
    if (!url) return null;

    return { gameId: replay.gameId, url, engineVersion: replay.engineVersion };
  }
}
