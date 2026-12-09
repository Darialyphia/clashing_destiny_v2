import type { Scheduler } from 'convex/server';
import { internal } from '../../_generated/api';
import type { UseCase } from '../../usecase';
import type { Email } from '../../utils/email';

export interface RequestPasswordResetInput {
  email: Email;
}

export class RequestPasswordResetUseCase
  implements UseCase<RequestPasswordResetInput, { success: true }>
{
  static INJECTION_KEY = 'requestPasswordResetUseCase' as const;

  constructor(protected ctx: { scheduler: Scheduler }) {}

  // the lookup and the email happen in a scheduled mutation, so the response and its timing
  // are the same whether or not an account uses this email
  async execute(input: RequestPasswordResetInput) {
    await this.ctx.scheduler.runAfter(0, internal.auth.sendPasswordResetEmail, {
      email: input.email.value
    });

    return { success: true } as const;
  }
}
