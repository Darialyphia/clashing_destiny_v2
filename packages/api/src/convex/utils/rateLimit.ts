export type RateLimit = { count: number; windowMs: number };

/** Whether doing it once more now is too much, given when it was done before. */
export const isOverRateLimit = (
  timestamps: number[],
  now: number,
  { count, windowMs }: RateLimit
) => timestamps.filter(timestamp => timestamp > now - windowMs).length >= count;
