import { describe, expect, it } from 'vitest';
import { emailConfigFromEnv } from '../src/convex/email/emailConfig';

const FROM = 'Duelyst Dominion <noreply@duelyst-dominion.com>';

describe('emailConfigFromEnv', () => {
  it('sends from the EMAIL_FROM address', () => {
    expect(emailConfigFromEnv({ EMAIL_FROM: FROM }).from).toBe(FROM);
  });

  it.each([undefined, '', '   '])('refuses to send when EMAIL_FROM is %j', value => {
    expect(() => emailConfigFromEnv({ EMAIL_FROM: value })).toThrow(
      'EMAIL_FROM is not configured'
    );
  });

  it('keeps Resend in test mode when RESEND_TEST_MODE is not set', () => {
    expect(emailConfigFromEnv({ EMAIL_FROM: FROM }).testMode).toBe(true);
  });

  it('sends real emails only when RESEND_TEST_MODE is exactly "false"', () => {
    expect(
      emailConfigFromEnv({ EMAIL_FROM: FROM, RESEND_TEST_MODE: 'false' }).testMode
    ).toBe(false);
  });

  it.each(['true', 'False', '0', 'no', ''])(
    'stays in test mode when RESEND_TEST_MODE is %j',
    value => {
      expect(
        emailConfigFromEnv({ EMAIL_FROM: FROM, RESEND_TEST_MODE: value }).testMode
      ).toBe(true);
    }
  );
});
