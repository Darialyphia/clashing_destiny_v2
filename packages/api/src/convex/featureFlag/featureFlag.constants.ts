/**
 * Every feature flag, with the value it has when it has no row in the `featureFlags` table.
 *
 * A new feature starts at false. Once it is released for good, remove its flag, along with the code it was hiding.
 * Say above each flag what it turns on, and whether it is safe to turn off again.
 */
export const FEATURE_FLAGS = {
  /**
   * Lets players get all the cards they are missing, from a button on the home page: for the alpha and beta tests.
   * Safe to turn off: players keep the cards, and the gifts that they haven't opened yet.
   */
  ALPHA_MISSING_CARDS_ACTION: false
} satisfies Record<string, boolean>;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;

export const isFeatureFlag = (key: string): key is FeatureFlag =>
  Object.keys(FEATURE_FLAGS).includes(key);
