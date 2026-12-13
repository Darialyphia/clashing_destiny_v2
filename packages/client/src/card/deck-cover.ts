import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import type { Nullable } from '@game/shared';

const getMostExpensive = <T extends { blueprint: CardBlueprint }>(cards: T[]) =>
  cards.reduce<T | undefined>((acc, current) => {
    if (!acc) return current;
    if (current.blueprint.kind === CARD_KINDS.LOCATION) return acc;
    if (acc.blueprint.kind === CARD_KINDS.LOCATION) return current;
    if (current.blueprint.manaCost > acc.blueprint.manaCost) return current;
    return acc;
  }, undefined);

/**
 * The card whose sprite is shown on a deck: the minion the player picked,
 * or the most expensive minion when they picked none or it left the deck.
 * A deck without minions shows its most expensive card.
 */
export const getDeckCover = <T extends { blueprint: CardBlueprint }>(
  cards: T[],
  coverBlueprintId: Nullable<string>
): T | undefined => {
  const minions = cards.filter(
    card => card.blueprint.kind === CARD_KINDS.MINION
  );
  const picked = minions.find(card => card.blueprint.id === coverBlueprintId);
  if (picked) return picked;

  return getMostExpensive(minions) ?? getMostExpensive(cards);
};
