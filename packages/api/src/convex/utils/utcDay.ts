export const ONE_DAY_IN_MS = 24 * 60 * 60 * 1000;

// daily rewards and caps reset at midnight UTC
export const startOfUtcDay = (timestamp: number) =>
  timestamp - (timestamp % ONE_DAY_IN_MS);
