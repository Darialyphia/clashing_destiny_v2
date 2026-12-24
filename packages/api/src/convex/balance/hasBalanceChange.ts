import { isEqualWith, omit } from 'lodash-es';
import type { StoredCardSnapshot } from './balance.schemas';

// shown on the card, but changing them doesn't change how it plays
const COSMETIC_FIELDS = [
  'name',
  'rarity'
] as const satisfies (keyof StoredCardSnapshot)[];

// tags without attributes only style the text around them, or break lines. Others, like <rt-location locations="left">, are
// replaced by something that players read.
const FORMATTING_TAG = /<\/?[\w-]+\s*\/?>/g;

const toReadText = (text: string) =>
  text.replace(FORMATTING_TAG, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

/** Whether a card plays differently from one version to the other. The formatting and case of its text don't matter. */
export const hasBalanceChange = (before: StoredCardSnapshot, after: StoredCardSnapshot) =>
  !isEqualWith(omit(before, COSMETIC_FIELDS), omit(after, COSMETIC_FIELDS), (a, b) =>
    typeof a === 'string' && typeof b === 'string'
      ? toReadText(a) === toReadText(b)
      : undefined
  );
