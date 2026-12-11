import type { Id } from '../../_generated/dataModel';
import type { UseCase } from '../../usecase';
import { AppError, DomainError } from '../../utils/error';
import type { GameId } from '../entities/game.entity';
import { canHaveReplay } from '../gameReplays';
import type { GameRepository } from '../repositories/game.repository';
import type { GameReplayRepository } from '../repositories/gameReplay.repository';

export type SaveGameReplayInput = {
  gameId: GameId;
  storageId: Id<'_storage'>;
  engineVersion: string;
};

export type SaveGameReplayOutput = {
  success: true;
};

export class SaveGameReplayUseCase
  implements UseCase<SaveGameReplayInput, SaveGameReplayOutput>
{
  static INJECTION_KEY = 'saveGameReplayUseCase' as const;

  constructor(
    private ctx: { gameRepo: GameRepository; gameReplayRepo: GameReplayRepository }
  ) {}

  async execute(input: SaveGameReplayInput): Promise<SaveGameReplayOutput> {
    const game = await this.ctx.gameRepo.getById(input.gameId);
    if (!game) {
      throw new AppError('Game not found');
    }

    if (!canHaveReplay(game)) {
      throw new DomainError('This game cannot have a replay');
    }

    const existing = await this.ctx.gameReplayRepo.getByGameId(game.id);
    if (existing) {
      throw new DomainError('This game already has a replay');
    }

    await this.ctx.gameReplayRepo.create({
      gameId: game.id,
      storageId: input.storageId,
      engineVersion: input.engineVersion
    });

    return { success: true };
  }
}
