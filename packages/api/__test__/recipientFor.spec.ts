import { describe, expect, it } from 'vitest';
import { recipientFor } from '../src/convex/email/emailConfig';

describe('recipientFor', () => {
  it('redirects a real address to delivered@resend.dev in test mode', () => {
    expect(recipientFor('player@gmail.com', true)).toBe('delivered@resend.dev');
  });

  it.each([
    'delivered@resend.dev',
    'bounced@resend.dev',
    'complained@resend.dev',
    'bounced+user-1@resend.dev'
  ])('keeps the Resend test address %s in test mode', address => {
    expect(recipientFor(address, true)).toBe(address);
  });

  it.each(['other@resend.dev', 'bounced@resend.com', 'bouncedx@resend.dev'])(
    'redirects the lookalike %s in test mode',
    address => {
      expect(recipientFor(address, true)).toBe('delivered@resend.dev');
    }
  );

  it('sends to the real address outside test mode', () => {
    expect(recipientFor('player@gmail.com', false)).toBe('player@gmail.com');
  });
});
