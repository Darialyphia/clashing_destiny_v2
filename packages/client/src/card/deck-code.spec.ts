import { describe, expect, it } from 'vitest';
import type { CardId } from '@game/api';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { CARD_SET_DICTIONARY } from '@game/engine/src/card/sets';
import { MAX_DECK_COPIES_PER_KIND } from '@game/engine/src/card/validators/standard.validator';
import { cardShortIds } from '@game/engine/src/generated/cards';
import { decodeDeckCode, encodeDeckCode, resolveDeckImport } from './deck-code';

const MAX_COPIES = MAX_DECK_COPIES_PER_KIND[CARD_KINDS.MINION];
const cardPool = Object.values(CARD_SET_DICTIONARY).flatMap(set => set.cards);
const minionsOf = (factionId: string) =>
  cardPool.filter(
    card => card.kind === CARD_KINDS.MINION && card.factionId === factionId
  );
const [songhai, songhai2] = minionsOf(FACTION_IDS.SONGHAI);
const [lyonar] = minionsOf(FACTION_IDS.LYONAR);
const [neutral] = minionsOf(FACTION_IDS.NEUTRAL);

const owned = (
  id: string,
  blueprintId: string,
  copiesOwned: number,
  isFoil = false
) => ({ id: id as CardId, blueprintId, copiesOwned, isFoil });

describe('deck code', () => {
  it.each(['My Deck', 'a~b', 'Été 龍 🔥', 'x~LYONAR'])(
    'decodes what it encodes, with the name "%s"',
    name => {
      const deck = {
        name,
        factionId: FACTION_IDS.SONGHAI,
        cards: [
          { blueprintId: songhai.id, copies: 3 },
          { blueprintId: lyonar.id, copies: 1 }
        ]
      };
      expect(decodeDeckCode(encodeDeckCode(deck))).toEqual(deck);
    }
  );

  it('decodes an empty deck', () => {
    const deck = { name: 'Empty', factionId: FACTION_IDS.VANAR, cards: [] };
    expect(decodeDeckCode(encodeDeckCode(deck))).toEqual(deck);
  });

  it('decodes the codes exported before they had a faction', () => {
    const code = btoa(`Été~3:${cardShortIds[songhai.id]}`);
    expect(decodeDeckCode(code)).toEqual({
      name: 'Été',
      factionId: null,
      cards: [{ blueprintId: songhai.id, copies: 3 }]
    });
  });

  it.each(['', 'not a code!', 'abcd', btoa('name~foo'), btoa('name~0:1')])(
    'rejects "%s"',
    code => {
      expect(decodeDeckCode(code)).toBeNull();
    }
  );
});

describe('deck import', () => {
  const resolve = (
    cards: Array<{ blueprintId: string; copies: number }>,
    collection: ReturnType<typeof owned>[]
  ) =>
    resolveDeckImport(
      { name: 'Deck', factionId: null, cards },
      collection,
      cardPool
    );

  it('uses foil copies first, then regular ones', () => {
    const { cards, missing } = resolve(
      [{ blueprintId: songhai.id, copies: 2 }],
      [owned('regular', songhai.id, 2), owned('foil', songhai.id, 1, true)]
    );
    expect(cards).toEqual([
      { cardId: 'foil', copies: 1 },
      { cardId: 'regular', copies: 1 }
    ]);
    expect(missing).toEqual([]);
  });

  it('merges the foil and regular entries of a card, up to the copies allowed', () => {
    const { cards, size } = resolve(
      [
        { blueprintId: songhai.id, copies: 1 },
        { blueprintId: songhai.id, copies: 50 }
      ],
      [owned('regular', songhai.id, 60)]
    );
    expect(cards).toEqual([{ cardId: 'regular', copies: MAX_COPIES }]);
    expect(size).toBe(MAX_COPIES);
  });

  it('lists the copies the player does not own', () => {
    const { cards, missing } = resolve(
      [
        { blueprintId: songhai.id, copies: 2 },
        { blueprintId: songhai2.id, copies: 2 }
      ],
      [owned('regular', songhai.id, 1)]
    );
    expect(cards).toEqual([{ cardId: 'regular', copies: 1 }]);
    expect(missing).toEqual([
      { blueprint: songhai, copies: 1 },
      { blueprint: songhai2, copies: 2 }
    ]);
  });

  it('guesses the faction from the cards when the code has none', () => {
    const { factionId } = resolve(
      [
        { blueprintId: neutral.id, copies: 3 },
        { blueprintId: lyonar.id, copies: 1 },
        { blueprintId: songhai.id, copies: 2 }
      ],
      []
    );
    expect(factionId).toBe(FACTION_IDS.SONGHAI);
    expect(
      resolve([{ blueprintId: neutral.id, copies: 3 }], []).factionId
    ).toBeNull();
  });
});
