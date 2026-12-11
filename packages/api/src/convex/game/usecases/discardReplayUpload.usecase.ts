import type { UseCase } from '../../usecase';
import type { GameId } from '../entities/game.entity';
import type {
  GameReplayRepository,
  ReplayStorageId
} from '../repositories/gameReplay.repository';

export type DiscardReplayUploadInput = {
  gameId: GameId;
  storageId: ReplayStorageId;
};

export type DiscardReplayUploadOutput = {
  success: true;
};

/**
 * Deletes a replay file the game server uploaded but could not link to its game.
 */
export class DiscardReplayUploadUseCase
  implements UseCase<DiscardReplayUploadInput, DiscardReplayUploadOutput>
{
  static INJECTION_KEY = 'discardReplayUploadUseCase' as const;

  constructor(private ctx: { gameReplayRepo: GameReplayRepository }) {}

  async execute(input: DiscardReplayUploadInput): Promise<DiscardReplayUploadOutput> {
    // the link may have been saved even though the game server never got the answer
    const replay = await this.ctx.gameReplayRepo.getByGameId(input.gameId);
    if (replay?.storageId === input.storageId) return { success: true };

    await this.ctx.gameReplayRepo.deleteFile(input.storageId);
    return { success: true };
  }
}
