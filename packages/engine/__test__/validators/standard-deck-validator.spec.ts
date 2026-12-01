import { describe, expect, it } from 'vitest';
import type { CardBlueprint } from '../../src/card/card-blueprint';
import { FACTION_IDS, type FactionId } from '../../src/card/factions/factions';
import { StandardDeckValidator } from '../../src/card/validators/standard.validator';
import type { ValidatableDeck } from '../../src/card/validators/deck.validator';
import { makeTestMinion } from '../helpers/test-cards';
import { testLocation } from '../helpers/test-session';

const songhai = makeTestMinion({ id: 'songhai', manaSupply: 2, factionId: FACTION_IDS.SONGHAI });
const lyonar = makeTestMinion({ id: 'lyonar', manaSupply: 2, factionId: FACTION_IDS.LYONAR });
const locations = ['loc-1', 'loc-2', 'loc-3', 'loc-4'].map(id => ({ ...testLocation, id }));

const cardPool: Record<string, CardBlueprint> = Object.fromEntries(
  [songhai, lyonar, ...locations].map(blueprint => [blueprint.id, blueprint])
);

// 30 main deck cards in copies of 2, plus the 4 locations
const deckOf = (factionId: FactionId | null): ValidatableDeck<null> => ({
  id: 'deck',
  name: 'Deck',
  factionId,
  isEqual: (first, second) => first.blueprintId === second.blueprintId,
  cards: [
    { blueprintId: lyonar.id, copies: 2, meta: null },
    { blueprintId: songhai.id, copies: 2, meta: null },
    ...Array.from({ length: 13 }, (_, i) => {
      const blueprint = makeTestMinion({
        id: `filler-${i}`,
        manaSupply: 2,
        factionId: FACTION_IDS.LYONAR
      });
      cardPool[blueprint.id] = blueprint;
      return { blueprintId: blueprint.id, copies: 2, meta: null };
    }),
    ...locations.map(location => ({ blueprintId: location.id, copies: 1, meta: null }))
  ]
});

describe('StandardDeckValidator', () => {
  const validator = new StandardDeckValidator<null>({ cardPool });

  it('accepts Off-faction cards in a deck with a Deck Faction', () => {
    expect(validator.validate(deckOf(FACTION_IDS.LYONAR))).toEqual({ result: 'success' });
  });

  it('still requires a Deck Faction', () => {
    expect(validator.validate(deckOf(null))).toMatchObject({
      result: 'failure',
      violations: [expect.objectContaining({ type: 'missing_faction' })]
    });
  });
});
