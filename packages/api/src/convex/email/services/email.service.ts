import { Resend } from '@convex-dev/resend';
import { components } from '../../_generated/api';
import type { MutationCtx } from '../../_generated/server';
import { emailConfigFromEnv, recipientFor } from '../emailConfig';

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
};

export class EmailService {
  static INJECTION_KEY = 'emailService' as const;

  constructor(
    private ctx: { resendCtx: Pick<MutationCtx, 'runQuery' | 'runMutation'> }
  ) {}

  /**
   * Queues the email in the Resend component: it is delivered after the mutation commits, with retries.
   * In test mode, an address that isn't a Resend test address is redirected to delivered@resend.dev,
   * with the intended one in an X-Original-To header (visible in the Resend log).
   * Throws when EMAIL_FROM is not set, which rolls back the calling mutation.
   */
  async send(message: EmailMessage) {
    // read at send time, so a deployment without email configured still deploys and runs
    const config = emailConfigFromEnv(process.env);
    const resend = new Resend(components.resend, { testMode: config.testMode });

    const to = recipientFor(message.to, config.testMode);
    const redirected = to !== message.to;
    if (redirected) {
      // loud on purpose: in production this means RESEND_TEST_MODE=false is missing
      console.warn(`Resend test mode: email to ${message.to} redirected to ${to}`);
    }

    return resend.sendEmail(this.ctx.resendCtx, {
      from: config.from,
      ...message,
      to,
      headers: redirected ? [{ name: 'X-Original-To', value: message.to }] : undefined
    });
  }
}
