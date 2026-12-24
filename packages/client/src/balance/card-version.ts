import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { CardChange } from '@game/api';

/**
 * The card as it was when the snapshot was taken, with its current art. Null if this version of the client doesn't
 * have the card, e.g. because it was removed from the game since.
 */
export const cardVersion = (
  cardId: string,
  snapshot: CardChange['before']
): CardBlueprint | null => {
  const blueprint = (CARDS_DICTIONARY as Record<string, CardBlueprint>)[cardId];
  if (!blueprint) return null;

  return { ...blueprint, ...snapshot } as CardBlueprint;
};
