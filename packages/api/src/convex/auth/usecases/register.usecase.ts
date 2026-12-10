import { type UseCase } from '../../usecase';
import { Email } from '../../utils/email';
import { Password } from '../../utils/password';
import type { AuthSession } from '../entities/session.entity';
import { AppError } from '../../utils/error';
import { Username } from '../../users/username';
import type { UserRepository } from '../../users/repositories/user.repository';
import type { DeckRepository } from '../../deck/repositories/deck.repository';
import type { SessionRepository } from '../repositories/session.repository';
import type { EventEmitter } from '../../shared/eventEmitter';
import { AccountCreatedEvent } from '../events/accountCreated.event';
import type { WalletRepository } from '../../currency/repositories/wallet.repository';
import type { AwardCurrencyUseCase } from '../../currency/usecases/awardCurrency.usecase';
import {
  CURRENCY_REWARDS,
  CURRENCY_SOURCES,
  CURRENCY_TYPES
} from '../../currency/currency.constants';

export interface RegisterInput {
  email: Email;
  username: Username;
  password: Password;
}

export interface RegisterOutput {
  session: AuthSession;
}

export class RegisterUseCase implements UseCase<RegisterInput, RegisterOutput> {
  static INJECTION_KEY = 'registerUseCase' as const;

  constructor(
    protected ctx: {
      userRepo: UserRepository;
      sessionRepo: SessionRepository;
      deckRepo: DeckRepository;
      walletRepo: WalletRepository;
      awardCurrencyUseCase: AwardCurrencyUseCase;
      eventEmitter: EventEmitter;
    }
  ) {}
  async validateEmail(email: Email) {
    const existing = await this.ctx.userRepo.getByEmail(email);
    if (existing) {
      throw new AppError('Email already in use');
    }
  }

  validateUsername(username: Username) {
    if (username.isReserved) {
      throw new AppError('This username is not available');
    }
  }

  async execute(input: RegisterInput): Promise<RegisterOutput> {
    await this.validateEmail(input.email);
    this.validateUsername(input.username);

    const userId = await this.ctx.userRepo.create({
      username: input.username,
      email: input.email,
      password: input.password
    });

    await this.ctx.walletRepo.create(userId);
    await this.ctx.awardCurrencyUseCase.execute({
      userId,
      amount: CURRENCY_REWARDS.SIGNUP_BONUS,
      currencyType: CURRENCY_TYPES.GOLD,
      source: CURRENCY_SOURCES.SIGNUP_BONUS
    });

    await this.ctx.eventEmitter.emit(
      AccountCreatedEvent.EVENT_NAME,
      new AccountCreatedEvent(userId)
    );

    const sessionId = await this.ctx.sessionRepo.create(userId);

    return { session: (await this.ctx.sessionRepo.getById(sessionId))! };
  }
}
