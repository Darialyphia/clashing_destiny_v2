import type { GameOverReason } from '@game/engine/src/game/game.enums';
import type { EventEmitter } from '../../shared/eventEmitter';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { AppError, DomainError } from '../../utils/error';
import { Game, type GameId } from '../entities/game.entity';
import { GameEndedEvent } from '../events/gameEnded.event';
import type { GameRepository } from '../repositories/game.repository';
import type { GamePlayerRepository } from '../repositories/gamePlayer.repository';

export type FinishGameInput = {
  gameId: GameId;
  winnerId: UserId | null;
  elapsedTurns?: number;
  endReason?: GameOverReason;
};

export type FinishGameOutput = {
  success: true;
};

export class FinishGameUseCase implements UseCase<FinishGameInput, FinishGameOutput> {
  static INJECTION_KEY = 'finishGameUseCase' as const;

  constructor(
    private ctx: {
      gameRepo: GameRepository;
      gamePlayerRepo: GamePlayerRepository;
      eventEmitter: EventEmitter;
    }
  ) {}

  async execute(input: FinishGameInput): Promise<FinishGameOutput> {
    const game = await this.ctx.gameRepo.getById(input.gameId);
    if (!game) {
      throw new AppError('Game not found');
    }

    if (!game.canFinish) {
      throw new DomainError('Game is not in ongoing status');
    }

    game.finish({
      winnerId: input.winnerId,
      elapsedTurns: input.elapsedTurns,
      endReason: input.endReason,
      finishedAt: Date.now()
    });
    if (game.cancellationId) {
      await this.ctx.gameRepo.abortCancellation(game);
    }
    await this.ctx.gameRepo.save(game);
    // the finish recorded each player's Game Result
    for (const player of game.players) {
      await this.ctx.gamePlayerRepo.save(player);
    }
    await this.ctx.eventEmitter.emit(
      GameEndedEvent.EVENT_NAME,
      new GameEndedEvent(game.id)
    );
    return { success: true };
  }
}
