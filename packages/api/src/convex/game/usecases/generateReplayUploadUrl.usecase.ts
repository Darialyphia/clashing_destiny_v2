import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { GameId } from '../entities/game.entity';
import { canHaveReplay } from '../gameReplays';
import type { GameRepository } from '../repositories/game.repository';
import type { GameReplayRepository } from '../repositories/gameReplay.repository';

export type GenerateReplayUploadUrlInput = {
  gameId: GameId;
};

export type GenerateReplayUploadUrlOutput = {
  // null when the game gets no replay, the game server then skips the upload
  uploadUrl: string | null;
};

export class GenerateReplayUploadUrlUseCase
  implements UseCase<GenerateReplayUploadUrlInput, GenerateReplayUploadUrlOutput>
{
  static INJECTION_KEY = 'generateReplayUploadUrlUseCase' as const;

  constructor(
    private ctx: { gameRepo: GameRepository; gameReplayRepo: GameReplayRepository }
  ) {}

  async execute(
    input: GenerateReplayUploadUrlInput
  ): Promise<GenerateReplayUploadUrlOutput> {
    const game = await this.ctx.gameRepo.getById(input.gameId);
    if (!game) {
      throw new AppError('Game not found');
    }

    if (!canHaveReplay(game)) return { uploadUrl: null };

    const existing = await this.ctx.gameReplayRepo.getByGameId(game.id);
    if (existing) return { uploadUrl: null };

    return { uploadUrl: await this.ctx.gameReplayRepo.generateUploadUrl() };
  }
}
