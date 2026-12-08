import type { UseCase } from '../../usecase';
import type { UserRepository } from '../../users/repositories/user.repository';
import { AppError } from '../../utils/error';
import type { GameId } from '../entities/game.entity';
import { computeGameRatings, type RatingChange } from '../gameRatings';
import type { GamePlayerRepository } from '../repositories/gamePlayer.repository';
import type { GameRepository } from '../repositories/game.repository';

export interface UpdateGameRatingsInput {
  gameId: GameId;
}

export interface UpdateGameRatingsOutput {
  changes: RatingChange[];
}

export class UpdateGameRatingsUseCase
  implements UseCase<UpdateGameRatingsInput, UpdateGameRatingsOutput>
{
  static INJECTION_KEY = 'updateGameRatingsUseCase' as const;

  constructor(
    protected ctx: {
      gameRepo: GameRepository;
      gamePlayerRepo: GamePlayerRepository;
      userRepo: UserRepository;
    }
  ) {}

  async execute(input: UpdateGameRatingsInput): Promise<UpdateGameRatingsOutput> {
    const game = await this.ctx.gameRepo.getById(input.gameId);
    if (!game) {
      throw new AppError('Game not found');
    }

    if (game.players.some(player => player.isRated)) return { changes: [] };

    const users = await Promise.all(
      game.players.map(async player => {
        const user = await this.ctx.userRepo.getById(player.userId);
        if (!user) throw new AppError('User not found');
        return user;
      })
    );

    const changes = computeGameRatings({
      type: game.type,
      status: game.status,
      winnerId: game.winnerId,
      players: users.map(user => ({ userId: user.id, rating: user.rating }))
    });

    for (const change of changes) {
      const user = users.find(user => user.id === change.userId)!;
      user.updateRating(change.after);
      await this.ctx.userRepo.save(user);

      const player = game.players.find(player => player.userId === change.userId)!;
      player.recordMmrChange(change.before.mmr, change.after.mmr);
      await this.ctx.gamePlayerRepo.save(player);
    }

    return { changes };
  }
}
