import type { UseCase } from '../../usecase';
import type { Email } from '../../utils/email';
import { getAppUrl } from '../../utils/appUrl';
import { generateSecureRandomString } from '../../utils/randomString';
import type { EmailService } from '../../email/services/email.service';
import type { UserRepository } from '../../users/repositories/user.repository';
import type { PasswordResetTokenRepository } from '../repositories/passwordResetToken.repository';
import {
  hashResetToken,
  isResetRequestTooSoon,
  passwordResetLink
} from '../passwordReset';

export interface SendPasswordResetEmailInput {
  email: Email;
}

export class SendPasswordResetEmailUseCase
  implements UseCase<SendPasswordResetEmailInput, void>
{
  static INJECTION_KEY = 'sendPasswordResetEmailUseCase' as const;

  constructor(
    protected ctx: {
      userRepo: UserRepository;
      passwordResetTokenRepo: PasswordResetTokenRepository;
      emailService: EmailService;
    }
  ) {}

  async execute(input: SendPasswordResetEmailInput) {
    const user = await this.ctx.userRepo.getByEmail(input.email);
    if (!user) return;

    const latestToken = await this.ctx.passwordResetTokenRepo.getLatestForUser(user.id);
    if (isResetRequestTooSoon(latestToken?._creationTime ?? null, Date.now())) return;

    // a new link replaces any earlier one
    await this.ctx.passwordResetTokenRepo.deleteAllForUser(user.id);
    const token = generateSecureRandomString();
    await this.ctx.passwordResetTokenRepo.create(user.id, await hashResetToken(token));

    const link = passwordResetLink(getAppUrl(), token);
    await this.ctx.emailService.send({
      to: user.email.value,
      subject: 'Reset your Duelyst Dominion password',
      html: [
        '<p>Someone asked to reset the password of your Duelyst Dominion account.</p>',
        `<p><a href="${link}">Choose a new password</a></p>`,
        '<p>This link works once and expires in 1 hour.</p>',
        "<p>If you didn't ask for this, you can ignore this email: your password stays the same.</p>"
      ].join('\n')
    });
  }
}
