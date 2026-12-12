import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { CURRENCY_SOURCES, CURRENCY_TYPES } from '../currency.constants';
import type { TransactionRepository } from '../repositories/transaction.repository';
import type { AwardCurrencyUseCase } from './awardCurrency.usecase';

export interface GrantPremiumPurchaseInput {
  userId: UserId;
  amount: number;
  checkoutSessionId: string;
  currency: string | null;
}

export interface GrantPremiumPurchaseOutput {
  granted: boolean;
}

export class GrantPremiumPurchaseUseCase
  implements UseCase<GrantPremiumPurchaseInput, GrantPremiumPurchaseOutput>
{
  static INJECTION_KEY = 'grantPremiumPurchaseUseCase' as const;

  constructor(
    protected ctx: {
      transactionRepo: TransactionRepository;
      awardCurrencyUseCase: AwardCurrencyUseCase;
    }
  ) {}

  async execute(input: GrantPremiumPurchaseInput): Promise<GrantPremiumPurchaseOutput> {
    // checkout.session.completed and async_payment_succeeded can both report the same paid session
    const alreadyGranted = await this.ctx.transactionRepo.existsForSourceId(
      CURRENCY_SOURCES.PREMIUM_PURCHASE,
      input.checkoutSessionId
    );
    if (alreadyGranted) return { granted: false };

    await this.ctx.awardCurrencyUseCase.execute({
      userId: input.userId,
      amount: input.amount,
      currencyType: CURRENCY_TYPES.PREMIUM,
      source: CURRENCY_SOURCES.PREMIUM_PURCHASE,
      sourceId: input.checkoutSessionId,
      // the player's first purchase decides in which currency EU rules want prices shown to them
      metadata: { currency: input.currency }
    });

    return { granted: true };
  }
}
