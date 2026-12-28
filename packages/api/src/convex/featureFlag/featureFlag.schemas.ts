import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const featureFlagSchemas = {
  // Edited by hand from the dashboard. A flag without a row has its default value, see FEATURE_FLAGS.
  featureFlags: defineTable({
    // a plain string: the row of a flag can outlive it
    key: v.string(),
    value: v.boolean()
  }).index('by_key', ['key'])
};
