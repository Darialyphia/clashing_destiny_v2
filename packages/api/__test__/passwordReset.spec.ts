import { describe, expect, it } from 'vitest';
import {
  hashResetToken,
  isResetRequestTooSoon,
  isResetTokenExpired,
  passwordResetLink
} from '../src/convex/auth/passwordReset';

describe('hashResetToken', () => {
  it('stores the SHA-256 hex digest of the token', async () => {
    // FIPS 180-2 test vector
    expect(await hashResetToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });
});

describe('isResetTokenExpired', () => {
  const createdAt = Date.parse('2026-12-09T10:00:00.000Z');

  it('accepts the token until the last millisecond of its hour', () => {
    expect(isResetTokenExpired(createdAt, Date.parse('2026-12-09T10:59:59.999Z'))).toBe(
      false
    );
  });

  it('rejects the token from one hour after it was created', () => {
    expect(isResetTokenExpired(createdAt, Date.parse('2026-12-09T11:00:00.000Z'))).toBe(
      true
    );
  });
});

describe('isResetRequestTooSoon', () => {
  const lastRequestAt = Date.parse('2026-12-09T10:00:00.000Z');

  it('ignores a new request less than 2 minutes after the last one', () => {
    expect(
      isResetRequestTooSoon(lastRequestAt, Date.parse('2026-12-09T10:01:59.999Z'))
    ).toBe(true);
  });

  it('accepts a new request from 2 minutes after the last one', () => {
    expect(
      isResetRequestTooSoon(lastRequestAt, Date.parse('2026-12-09T10:02:00.000Z'))
    ).toBe(false);
  });

  it('accepts the first request', () => {
    expect(isResetRequestTooSoon(null, lastRequestAt)).toBe(false);
  });
});

describe('passwordResetLink', () => {
  it.each(['https://duelyst-dominion.com', 'https://duelyst-dominion.com/'])(
    'points to the reset page of %s with the token',
    appUrl => {
      expect(passwordResetLink(appUrl, 'k7pq2x')).toBe(
        `${appUrl.replace(/\/$/, '')}/reset-password?token=k7pq2x`
      );
    }
  );
});
