import { describe, expect, it } from 'vitest';
import { formatChangeDay } from './change-day';

describe('formatChangeDay', () => {
  const now = Date.UTC(2026, 11, 24, 23, 30);

  it('names the last two days', () => {
    expect(formatChangeDay(Date.UTC(2026, 11, 24), now)).toBe('Today');
    expect(formatChangeDay(Date.UTC(2026, 11, 23), now)).toBe('Yesterday');
  });

  it('displays the UTC date of older days', () => {
    expect(formatChangeDay(Date.UTC(2026, 11, 22), now)).toBe('December 22');
  });
});
