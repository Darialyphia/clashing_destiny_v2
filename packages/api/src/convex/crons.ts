import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();

crons.interval(
  'remove old emails from the resend component',
  { hours: 1 },
  internal.email.cleanupEmails.cleanupResendEmails
);

export default crons;
