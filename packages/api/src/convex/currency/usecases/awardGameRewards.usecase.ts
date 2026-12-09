import type { UseCase } from '../../usecase';
import type { GameId } from '../../game/entities/game.entity';
import type { GameRepository } from '../../game/repositories/game.repository';
import type { GamePlayerRepository } from '../../game/repositories/gamePlayer.repository';
import { AppError } from '../../utils/error';
import { startOfUtcDay } from '../../utils/utcDay';
import {
  CURRENCY_SOURCES,
  CURRENCY_TYPES,
  type CurrencySource
} from '../currency.constants';
import type { UserId } from '../../users/entities/user.entity';
import { computeGameRewards, type PlayerGameRewards } from '../gameRewards';
import type { TransactionRepository } from '../repositories/transaction.repository';
import type { AwardCurrencyUseCase } from './awardCurrency.usecase';

export interface AwardGameRewardsInput {
  gameId: GameId;
}

export interface AwardGameRewardsOutput {
  rewards: PlayerGameRewards[];
}

export class AwardGameRewardsUseCase
  implements UseCase<AwardGameRewardsInput, AwardGameRewardsOutput>
{
  static INJECTION_KEY = 'awardGameRewardsUseCase' as const;

  constructor(
    protected ctx: {
      gameRepo: GameRepository;
      gamePlayerRepo: GamePlayerRepository;
      transactionRepo: TransactionRepository;
      awardCurrencyUseCase: AwardCurrencyUseCase;
    }
  ) {}

  async execute(input: AwardGameRewardsInput): Promise<AwardGameRewardsOutput> {
    const game = await this.ctx.gameRepo.getById(input.gameId);
    if (!game) {
      throw new AppError('Game not found');
    }

    if (game.players.some(player => player.isRewarded)) return { rewards: [] };
    // games rewarded before rewards were recorded on their players only have transactions
    const hasRewardTransactions = await this.ctx.transactionRepo.existsForSourceId(
      CURRENCY_SOURCES.GAME_PARTICIPATION,
      game.id
    );
    if (hasRewardTransactions) return { rewards: [] };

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
      await this.awardGold(
        game.id,
        reward.userId,
        reward.victoryGold,
        CURRENCY_SOURCES.GAME_VICTORY
      );
      await this.awardGold(
        game.id,
        reward.userId,
        reward.participationGold,
        CURRENCY_SOURCES.GAME_PARTICIPATION
      );

      const player = game.players.find(player => player.userId === reward.userId)!;
      player.recordGoldRewards({
        victory: reward.victoryGold,
        participation: reward.participationGold,
        dailyCapReached: reward.dailyCapReached
      });
      await this.ctx.gamePlayerRepo.save(player);
    }

    return { rewards };
  }

  private async awardGold(
    gameId: GameId,
    userId: UserId,
    amount: number,
    source: CurrencySource
  ) {
    if (amount <= 0) return;
    await this.ctx.awardCurrencyUseCase.execute({
      userId,
      amount,
      currencyType: CURRENCY_TYPES.GOLD,
      source,
      sourceId: gameId
    });
  }
}
