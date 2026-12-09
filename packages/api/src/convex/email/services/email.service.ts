import { Resend } from '@convex-dev/resend';
import { components } from '../../_generated/api';
import type { MutationCtx } from '../../_generated/server';
import { emailConfigFromEnv } from '../emailConfig';

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
};

export class EmailService {
  static INJECTION_KEY = 'emailService' as const;

  constructor(private ctx: { resendCtx: Pick<MutationCtx, 'runQuery' | 'runMutation'> }) {}

  /**
   * Queues the email in the Resend component: it is delivered after the mutation commits, with retries.
   * Throws when EMAIL_FROM is not set, or in test mode when `to` is not a Resend test address
   * (e.g. delivered@resend.dev). Either error rolls back the calling mutation.
   */
  async send(message: EmailMessage) {
    // read at send time, so a deployment without email configured still deploys and runs
    const config = emailConfigFromEnv(process.env);
    const resend = new Resend(components.resend, { testMode: config.testMode });

    return resend.sendEmail(this.ctx.resendCtx, { from: config.from, ...message });
  }
}
