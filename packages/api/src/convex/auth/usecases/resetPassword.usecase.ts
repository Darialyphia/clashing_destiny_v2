import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { Password } from '../../utils/password';
import type { UserRepository } from '../../users/repositories/user.repository';
import type { SessionRepository } from '../repositories/session.repository';
import type { PasswordResetTokenRepository } from '../repositories/passwordResetToken.repository';
import { hashResetToken, isResetTokenExpired } from '../passwordReset';

export interface ResetPasswordInput {
  token: string;
  password: Password;
}

export class ResetPasswordUseCase implements UseCase<ResetPasswordInput, { success: true }> {
  static INJECTION_KEY = 'resetPasswordUseCase' as const;

  constructor(
    protected ctx: {
      userRepo: UserRepository;
      sessionRepo: SessionRepository;
      passwordResetTokenRepo: PasswordResetTokenRepository;
    }
  ) {}

  async execute(input: ResetPasswordInput) {
    const record = await this.ctx.passwordResetTokenRepo.getByTokenHash(
      await hashResetToken(input.token)
    );
    const user = record ? await this.ctx.userRepo.getById(record.userId) : null;
    if (!record || !user || isResetTokenExpired(record._creationTime, Date.now())) {
      throw new AppError('This reset link is invalid or has expired');
    }

    user.changePassword(await input.password.toHash());
    await this.ctx.userRepo.save(user);

    // signs out every device that might be using the old password, and makes the link single-use
    await this.ctx.sessionRepo.deleteAllForUser(user.id);
    await this.ctx.passwordResetTokenRepo.deleteAllForUser(user.id);

    return { success: true } as const;
  }
}
