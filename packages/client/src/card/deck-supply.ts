import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import {
  isEligibleForDeckFaction,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { isFunction } from '@game/shared';

const isOffFaction = (
  blueprint: CardBlueprint,
  deckFactionId: FactionId | null
) => !!deckFactionId && !isEligibleForDeckFaction(blueprint, deckFactionId);

/** The Supply a card has in a deck of that faction: Off-faction cards have 1 less. Locations have none. */
export const supplyInDeck = (
  blueprint: CardBlueprint,
  deckFactionId: FactionId | null
): number | undefined => {
  const supply = 'manaSupply' in blueprint ? blueprint.manaSupply : undefined;
  if (supply === undefined || supply === null) return undefined;

  return isOffFaction(blueprint, deckFactionId)
    ? Math.max(0, supply - 1)
    : supply;
};

/** The mana cost a card has in a deck of that faction: Loyalty X makes Off-faction cards cost X more. Locations have none. */
export const costInDeck = (
  blueprint: CardBlueprint,
  deckFactionId: FactionId | null
): number | undefined => {
  if (!('manaCost' in blueprint)) return undefined;
  if (!isOffFaction(blueprint, deckFactionId)) return blueprint.manaCost;

  // the amount is only known by the modifier the card gets in a game, and by its text
  const description = isFunction(blueprint.description)
    ? blueprint.description()
    : blueprint.description;
  const loyalty = description.match(/<rt-keyword>Loyalty (\d+)</)?.[1] ?? 0;
  return blueprint.manaCost + Number(loyalty);
};
