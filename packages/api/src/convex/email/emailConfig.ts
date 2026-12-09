import { AppError } from '../utils/error';

export type EmailConfig = {
  from: string;
  testMode: boolean;
};

export const emailConfigFromEnv = (
  env: Record<string, string | undefined>
): EmailConfig => {
  const from = env.EMAIL_FROM?.trim();
  if (!from) throw new AppError('EMAIL_FROM is not configured');

  return {
    from,
    testMode: env.RESEND_TEST_MODE !== 'false'
  };
};

export const TEST_RECIPIENT = 'delivered@resend.dev';

// mirrors the Resend component's check: delivered, bounced or complained @resend.dev, with an optional +label
const isResendTestAddress = (address: string) => {
  const [local, domain] = address.split('@');
  if (domain !== 'resend.dev') return false;
  return ['delivered', 'bounced', 'complained'].some(
    name => local === name || local.startsWith(`${name}+`)
  );
};

// test mode only delivers to Resend test addresses: redirect instead of failing,
// so dev flows work for any player and never reveal whether an address has an account
export const recipientFor = (to: string, testMode: boolean): string => {
  if (!testMode || isResendTestAddress(to)) return to;
  return TEST_RECIPIENT;
};
