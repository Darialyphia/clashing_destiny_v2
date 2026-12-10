import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { Password } from '../../utils/password';
import type { UserRepository } from '../../users/repositories/user.repository';
import { ensureAuthenticated } from '../auth.utils';
import type { AuthSession } from '../entities/session.entity';
import type { SessionRepository } from '../repositories/session.repository';
import type { PasswordResetTokenRepository } from '../repositories/passwordResetToken.repository';

export interface ChangePasswordInput {
  currentPassword: Password;
  newPassword: Password;
}

export class ChangePasswordUseCase
  implements UseCase<ChangePasswordInput, { success: true }>
{
  static INJECTION_KEY = 'changePasswordUseCase' as const;

  constructor(
    protected ctx: {
      session: AuthSession | null;
      userRepo: UserRepository;
      sessionRepo: SessionRepository;
      passwordResetTokenRepo: PasswordResetTokenRepository;
    }
  ) {}

  async execute(input: ChangePasswordInput) {
    const session = ensureAuthenticated(this.ctx.session);
    const user = await this.ctx.userRepo.getById(session.userId);
    if (!user) throw new AppError('User not found');

    if (!(await input.currentPassword.verify(user.passwordHash))) {
      throw new AppError('Your current password is incorrect');
    }

    user.changePassword(await input.newPassword.toHash());
    await this.ctx.userRepo.save(user);

    // signs out the other devices that might be using the old password, but not this one;
    // a reset link sent before the change no longer works either
    await this.ctx.sessionRepo.deleteOthersForUser(user.id, session._id);
    await this.ctx.passwordResetTokenRepo.deleteAllForUser(user.id);

    return { success: true } as const;
  }
}
