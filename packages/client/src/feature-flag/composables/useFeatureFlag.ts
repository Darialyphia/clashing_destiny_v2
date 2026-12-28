import { api, FEATURE_FLAGS, type FeatureFlag } from '@game/api';
import { useConvexQuery } from '@/convex/composables';

/**
 * Whether a feature is turned on, updated live when the flag is edited.
 * It has its default value while loading, or if it can't be loaded.
 *
 * This only hides the feature: what it calls on the api has to check the flag too.
 */
export const useFeatureFlag = (key: FeatureFlag) => {
  const { data } = useConvexQuery(api.featureFlags.get, { key });

  return computed<boolean>(() => data.value ?? FEATURE_FLAGS[key]);
};
