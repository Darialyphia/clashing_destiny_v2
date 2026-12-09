import {
  PASSWORD_RESET_REQUEST_COOLDOWN_MS,
  PASSWORD_RESET_TOKEN_LIFETIME_MS
} from './auth.constants';

// only the hash is stored: someone reading the database can't use it to reset a password
export const hashResetToken = async (token: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(
    ''
  );
};

export const isResetTokenExpired = (createdAt: number, now: number) =>
  now >= createdAt + PASSWORD_RESET_TOKEN_LIFETIME_MS;

export const isResetRequestTooSoon = (lastRequestAt: number | null, now: number) =>
  lastRequestAt !== null && now < lastRequestAt + PASSWORD_RESET_REQUEST_COOLDOWN_MS;

export const passwordResetLink = (appUrl: string, token: string) =>
  `${appUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
