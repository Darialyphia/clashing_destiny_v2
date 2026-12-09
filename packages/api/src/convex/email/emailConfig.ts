import { AppError } from '../utils/error';

export type EmailConfig = {
  from: string;
  testMode: boolean;
};

export const emailConfigFromEnv = (env: Record<string, string | undefined>): EmailConfig => {
  const from = env.EMAIL_FROM?.trim();
  if (!from) throw new AppError('EMAIL_FROM is not configured');

  return {
    from,
    // only an explicit opt-out sends real emails, so a misconfigured deployment can't email players
    testMode: env.RESEND_TEST_MODE !== 'false'
  };
};
