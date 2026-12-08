import { describe, expect, it } from 'vitest';
import { startOfUtcDay } from '../src/convex/utils/utcDay';

describe('startOfUtcDay', () => {
  it('returns midnight UTC of the same day for the last millisecond of a day', () => {
    expect(startOfUtcDay(Date.parse('2026-12-08T23:59:59.999Z'))).toBe(
      Date.parse('2026-12-08T00:00:00.000Z')
    );
  });

  it('returns the timestamp itself at midnight UTC', () => {
    expect(startOfUtcDay(Date.parse('2026-12-09T00:00:00.000Z'))).toBe(
      Date.parse('2026-12-09T00:00:00.000Z')
    );
  });
});
