import { describe, expect, it, vi } from 'vitest';
import type { DatabaseReader } from '../src/convex/_generated/server';
import type { FeatureFlag } from '../src/convex/featureFlag/featureFlag.constants';
import { FeatureFlagReadRepository } from '../src/convex/featureFlag/repositories/featureFlag.repository';
import { GetFeatureFlagUseCase } from '../src/convex/featureFlag/usecases/getFeatureFlag.usecase';

// the real flags come and go
vi.mock('../src/convex/featureFlag/featureFlag.constants', () => {
  const FEATURE_FLAGS = { released: true, upcoming: false };
  return {
    FEATURE_FLAGS,
    isFeatureFlag: (key: string) => Object.keys(FEATURE_FLAGS).includes(key)
  };
});

const setup = (rows: { key: string; value: boolean }[] = []) => {
  const db = {
    query: () => ({
      withIndex: (_: string, range: (q: unknown) => string) => {
        const key = range({ eq: (_field: string, value: string) => value });
        return { first: async () => rows.find(row => row.key === key) ?? null };
      }
    })
  } as unknown as DatabaseReader;
  const featureFlagReadRepo = new FeatureFlagReadRepository({ db });

  return {
    isEnabled: (key: string) => featureFlagReadRepo.isEnabled(key as FeatureFlag),
    get: (key: string) =>
      new GetFeatureFlagUseCase({ featureFlagReadRepo }).execute({ key })
  };
};

describe('feature flags', () => {
  it('have their default value without a row', async () => {
    const { isEnabled } = setup();

    expect(await isEnabled('released')).toBe(true);
    expect(await isEnabled('upcoming')).toBe(false);
  });

  it('have the value of their row, whatever the default', async () => {
    const { isEnabled } = setup([
      { key: 'released', value: false },
      { key: 'upcoming', value: true }
    ]);

    expect(await isEnabled('released')).toBe(false);
    expect(await isEnabled('upcoming')).toBe(true);
  });

  it('are null for clients once removed, even if their row is still there', async () => {
    const { get } = setup([{ key: 'removed', value: true }]);

    expect(await get('removed')).toBeNull();
    expect(await get('released')).toBe(true);
  });
});
