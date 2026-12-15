import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import {
  CURRENCY_REWARDS,
  CURRENCY_SOURCES,
  CURRENCY_TYPES
} from '../../currency/currency.constants';
import type { TransactionRepository } from '../../currency/repositories/transaction.repository';
import type { AwardCurrencyUseCase } from '../../currency/usecases/awardCurrency.usecase';
import type { UseCase } from '../../usecase';
import { startOfUtcDay } from '../../utils/utcDay';

export type CheckInInput = Record<string, never>;

export type CheckInOutput = {
  dailyLoginReward: { gold: number; premium: number } | null;
};

export class CheckInUseCase implements UseCase<CheckInInput, CheckInOutput> {
  static INJECTION_KEY = 'checkInUseCase' as const;

  constructor(
    private ctx: {
      session: AuthSession | null;
      transactionRepo: TransactionRepository;
      awardCurrencyUseCase: AwardCurrencyUseCase;
    }
  ) {}

  async execute(): Promise<CheckInOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const claimedToday = await this.ctx.transactionRepo.countByUserIdAndSourceSince(
      session.userId,
      CURRENCY_SOURCES.DAILY_LOGIN,
      startOfUtcDay(Date.now())
    );
    if (claimedToday > 0) return { dailyLoginReward: null };

    await this.ctx.awardCurrencyUseCase.execute({
      userId: session.userId,
      amount: CURRENCY_REWARDS.DAILY_LOGIN,
      currencyType: CURRENCY_TYPES.GOLD,
      source: CURRENCY_SOURCES.DAILY_LOGIN
    });
    await this.ctx.awardCurrencyUseCase.execute({
      userId: session.userId,
      amount: CURRENCY_REWARDS.DAILY_LOGIN_PREMIUM,
      currencyType: CURRENCY_TYPES.PREMIUM,
      source: CURRENCY_SOURCES.DAILY_LOGIN
    });

    return {
      dailyLoginReward: {
        gold: CURRENCY_REWARDS.DAILY_LOGIN,
        premium: CURRENCY_REWARDS.DAILY_LOGIN_PREMIUM
      }
    };
  }
}
