import { components } from '../_generated/api';
import { internalMutation } from '../_generated/server';

const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// the Resend component keeps every email (recipient, body with reset links) until deleted
export const cleanupResendEmails = internalMutation({
  args: {},
  handler: async ctx => {
    await ctx.scheduler.runAfter(0, components.resend.lib.cleanupOldEmails, {
      olderThan: ONE_WEEK_MS
    });
    // abandoned emails usually point to a bug, so they are kept longer to investigate
    await ctx.scheduler.runAfter(0, components.resend.lib.cleanupAbandonedEmails, {
      olderThan: 4 * ONE_WEEK_MS
    });
  }
});
