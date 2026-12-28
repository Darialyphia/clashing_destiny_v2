import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import {
  isEligibleForDeckFaction,
  type FactionId
} from '@game/engine/src/card/factions/factions';

/** The Supply a card has in a deck of that faction: Off-faction cards have 1 less. Locations have none. */
export const supplyInDeck = (
  blueprint: CardBlueprint,
  deckFactionId: FactionId | null
): number | undefined => {
  const supply = 'manaSupply' in blueprint ? blueprint.manaSupply : undefined;
  if (supply === undefined || supply === null) return undefined;

  const isOffFaction =
    !!deckFactionId && !isEligibleForDeckFaction(blueprint, deckFactionId);
  return isOffFaction ? Math.max(0, supply - 1) : supply;
};
