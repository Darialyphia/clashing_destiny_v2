import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { CURRENCY_SOURCES, CURRENCY_TYPES } from '../currency.constants';
import type { TransactionRepository } from '../repositories/transaction.repository';
import type { WalletRepository } from '../repositories/wallet.repository';
import type { UserRepository } from '../../users/repositories/user.repository';

export interface RevokePremiumPurchaseInput {
  userId: UserId;
  // total amount that should have been taken back for this charge so far
  targetAmount: number;
  chargeId: string;
}

export interface RevokePremiumPurchaseOutput {
  revoked: number;
}

export class RevokePremiumPurchaseUseCase
  implements UseCase<RevokePremiumPurchaseInput, RevokePremiumPurchaseOutput>
{
  static INJECTION_KEY = 'revokePremiumPurchaseUseCase' as const;

  constructor(
    protected ctx: {
      walletRepo: WalletRepository;
      transactionRepo: TransactionRepository;
      userRepo: UserRepository;
    }
  ) {}

  async execute(input: RevokePremiumPurchaseInput): Promise<RevokePremiumPurchaseOutput> {
    // a deleted account has no wallet left to take from, and must not get one back
    const user = await this.ctx.userRepo.getById(input.userId);
    if (!user || user.isDeleted) return { revoked: 0 };

    // revocations converge on a target per charge rather than applying deltas, so
    // redelivered webhooks, successive partial refunds and a refund followed by a lost
    // dispute never take back more than was bought
    const previous = await this.ctx.transactionRepo.getBySourceId(
      CURRENCY_SOURCES.PREMIUM_REFUND,
      input.chargeId
    );
    const alreadyRevoked = previous.reduce((total, tx) => total - tx.amount, 0);
    const amount = input.targetAmount - alreadyRevoked;
    if (amount <= 0) return { revoked: 0 };

    const wallet = await this.ctx.walletRepo.getOrCreate(input.userId);
    const balanceBefore = wallet.premiumCurrency;
    wallet.revoke(amount, CURRENCY_TYPES.PREMIUM);
    await this.ctx.walletRepo.save(wallet);

    await this.ctx.transactionRepo.create({
      userId: input.userId,
      currencyType: CURRENCY_TYPES.PREMIUM,
      amount: -amount,
      balanceBefore,
      balanceAfter: balanceBefore - amount,
      source: CURRENCY_SOURCES.PREMIUM_REFUND,
      sourceId: input.chargeId
    });

    return { revoked: amount };
  }
}
