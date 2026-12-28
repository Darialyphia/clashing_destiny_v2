import type { DatabaseReader } from '../../_generated/server';
import { FEATURE_FLAGS, type FeatureFlag } from '../featureFlag.constants';

export class FeatureFlagReadRepository {
  static INJECTION_KEY = 'featureFlagReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  async isEnabled(key: FeatureFlag): Promise<boolean> {
    // not unique(): rows are added by hand, and a duplicate shouldn't break the feature
    const flag = await this.ctx.db
      .query('featureFlags')
      .withIndex('by_key', q => q.eq('key', key))
      .first();

    return flag?.value ?? FEATURE_FLAGS[key];
  }
}
