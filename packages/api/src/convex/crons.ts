import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();

crons.interval(
  'remove old emails from the resend component',
  { hours: 1 },
  internal.email.cleanupEmails.cleanupResendEmails
);

crons.interval(
  'remove expired password reset tokens',
  { hours: 1 },
  internal.auth.cleanupExpiredPasswordResetTokens
);

export default crons;
