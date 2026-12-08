import type { UseCase } from '../../usecase';
import type { GameId } from '../../game/entities/game.entity';
import type { GameRepository } from '../../game/repositories/game.repository';
import { AppError } from '../../utils/error';
import { startOfUtcDay } from '../../utils/utcDay';
import { CURRENCY_SOURCES, CURRENCY_TYPES } from '../currency.constants';
import { computeGameRewards, type GameReward } from '../gameRewards';
import type { TransactionRepository } from '../repositories/transaction.repository';
import type { AwardCurrencyUseCase } from './awardCurrency.usecase';

export interface AwardGameRewardsInput {
  gameId: GameId;
}

export interface AwardGameRewardsOutput {
  rewards: GameReward[];
}

export class AwardGameRewardsUseCase
  implements UseCase<AwardGameRewardsInput, AwardGameRewardsOutput>
{
  static INJECTION_KEY = 'awardGameRewardsUseCase' as const;

  constructor(
    protected ctx: {
      gameRepo: GameRepository;
      transactionRepo: TransactionRepository;
      awardCurrencyUseCase: AwardCurrencyUseCase;
    }
  ) {}

  async execute(input: AwardGameRewardsInput): Promise<AwardGameRewardsOutput> {
    const game = await this.ctx.gameRepo.getById(input.gameId);
    if (!game) {
      throw new AppError('Game not found');
    }

    // every rewarded player gets a participation transaction, so it marks the game as rewarded
    const alreadyRewarded = await this.ctx.transactionRepo.existsForSourceId(
      CURRENCY_SOURCES.GAME_PARTICIPATION,
      game.id
    );
    if (alreadyRewarded) return { rewards: [] };

    const today = startOfUtcDay(Date.now());
    const players = await Promise.all(
      game.players.map(async player => ({
        userId: player.userId,
        rewardedGamesToday: await this.ctx.transactionRepo.countByUserIdAndSourceSince(
          player.userId,
          CURRENCY_SOURCES.GAME_PARTICIPATION,
          today
        )
      }))
    );

    const rewards = computeGameRewards({
      type: game.type,
      status: game.status,
      winnerId: game.winnerId,
      elapsedTurns: game.elapsedTurns,
      players
    });

    for (const reward of rewards) {
      await this.ctx.awardCurrencyUseCase.execute({
        userId: reward.userId,
        amount: reward.amount,
        currencyType: CURRENCY_TYPES.GOLD,
        source: reward.source,
        sourceId: game.id
      });
    }

    return { rewards };
  }
}
