import { describe, expect, it } from 'vitest';
import { CARD_KINDS, CARD_SETS, RARITIES } from '@game/engine/src/card/card.enums';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { isEligibleForDeckFaction } from '@game/engine/src/card/factions/factions';
import { StandardDeckValidator } from '@game/engine/src/card/validators/standard.validator';
import { cardsBySet } from '@game/engine/src/generated/cards';
import { premadeDecks } from '../src/convex/deck/premadeDecks';

// the generated summaries hold every field the deck rules read
const cardPool = Object.fromEntries(
  cardsBySet[CARD_SETS.CORE].filter(card => card.collectable).map(card => [card.id, card])
) as unknown as Record<string, CardBlueprint>;

const starterDecks = premadeDecks.filter(deck => deck.isGrantedOnAccountCreation);

describe('starter decks', () => {
  it.each(starterDecks)('$name is a legal deck', deck => {
    const validator = new StandardDeckValidator<null>({ cardPool });

    expect(
      validator.validate({
        id: deck.id,
        name: deck.name,
        factionId: deck.factionId,
        isEqual: (first, second) => first.blueprintId === second.blueprintId,
        cards: deck.mainDeck.map(card => ({ ...card, meta: null }))
      })
    ).toEqual({ result: 'success' });
  });

  it.each(starterDecks)('$name follows the starter rarity distribution', deck => {
    const copiesByRarity: Record<string, number> = {};
    for (const { blueprintId, copies } of deck.mainDeck) {
      const blueprint = cardPool[blueprintId];
      if (blueprint.kind === CARD_KINDS.LOCATION) continue;
      copiesByRarity[blueprint.rarity] = (copiesByRarity[blueprint.rarity] ?? 0) + copies;
    }

    expect(copiesByRarity).toEqual({
      [RARITIES.LEGENDARY]: 1,
      [RARITIES.EPIC]: 2,
      [RARITIES.RARE]: 7,
      [RARITIES.COMMON]: 20
    });
  });

  it.each(starterDecks)('$name has no Off-faction card', deck => {
    const offFaction = deck.mainDeck.filter(
      card => !isEligibleForDeckFaction(cardPool[card.blueprintId], deck.factionId)
    );

    expect(offFaction).toEqual([]);
  });
});
