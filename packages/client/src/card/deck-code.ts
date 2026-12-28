import type { CardId } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import {
  isDeckFactionId,
  type DeckFactionId,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { MAX_DECK_COPIES_PER_KIND } from '@game/engine/src/card/validators/standard.validator';
import {
  cardIdByShortId,
  cardShortIds
} from '@game/engine/src/generated/cards';

type DeckCodeCard = { blueprintId: string; copies: number };

export type DecodedDeck = {
  name: string;
  /** null for the codes exported before they had a faction */
  factionId: DeckFactionId | null;
  cards: DeckCodeCard[];
};

const DEFAULT_IMPORTED_DECK_NAME = 'Imported Deck';
const CARD_GROUP_REGEX = /^[1-9]\d*:\d+(\.\d+)*$/;

const toBase64 = (text: string) =>
  btoa(
    Array.from(new TextEncoder().encode(text), byte =>
      String.fromCharCode(byte)
    ).join('')
  );

const fromBase64 = (encoded: string) => {
  const binary = atob(encoded);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, char => char.charCodeAt(0))
    );
  } catch {
    // older codes were not encoded in UTF-8
    return binary;
  }
};

/**
 * Format: base64(name~cards~factionId)
 * Cards are grouped by copies to keep the code short: copies:card.card|copies:card
 */
export const encodeDeckCode = (deck: {
  name: string;
  factionId: FactionId | null;
  cards: DeckCodeCard[];
}) => {
  const shortIdsByCopies = new Map<number, number[]>();
  for (const { blueprintId, copies } of deck.cards) {
    const shortIds = shortIdsByCopies.get(copies) ?? [];
    shortIds.push(cardShortIds[blueprintId]);
    shortIdsByCopies.set(copies, shortIds);
  }
  const cards = Array.from(
    shortIdsByCopies,
    ([copies, shortIds]) => `${copies}:${shortIds.join('.')}`
  ).join('|');

  return toBase64([deck.name, cards, deck.factionId ?? ''].join('~'));
};

/** Returns null if the code is not a valid deck code. */
export const decodeDeckCode = (deckCode: string): DecodedDeck | null => {
  let decoded: string;
  try {
    decoded = fromBase64(deckCode);
  } catch {
    return null;
  }

  // read from the end: the name is the only part that can contain a ~
  const parts = decoded.split('~');
  const lastPart = parts.at(-1);
  const hasFaction =
    parts.length > 2 && (lastPart === '' || isDeckFactionId(lastPart));
  const factionId = hasFaction ? parts.pop() : null;
  const encodedCards = parts.pop();
  if (parts.length === 0 || encodedCards === undefined) return null;

  const groups = encodedCards ? encodedCards.split('|') : [];
  if (!groups.every(group => CARD_GROUP_REGEX.test(group))) return null;

  return {
    name: parts.join('~').trim() || DEFAULT_IMPORTED_DECK_NAME,
    factionId: isDeckFactionId(factionId) ? factionId : null,
    cards: groups.flatMap(group => {
      const [copies, shortIds] = group.split(':');
      return shortIds
        .split('.')
        .map(shortId => cardIdByShortId[Number(shortId)])
        .filter(blueprintId => !!blueprintId)
        .map(blueprintId => ({ blueprintId, copies: Number(copies) }));
    })
  };
};

/** The faction with the most cards: a deck can also have Off-faction cards. */
const guessFaction = (
  cards: Array<{ blueprint: CardBlueprint; copies: number }>
) => {
  const copiesByFaction = new Map<DeckFactionId, number>();
  for (const { blueprint, copies } of cards) {
    const factionId = 'factionId' in blueprint ? blueprint.factionId : null;
    if (!isDeckFactionId(factionId)) continue;
    copiesByFaction.set(
      factionId,
      (copiesByFaction.get(factionId) ?? 0) + copies
    );
  }

  return [...copiesByFaction].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

/** Finds the cards of a decoded deck, whoever owns them: one entry per card, up to the copies allowed. */
export const resolveDeckCards = <T extends CardBlueprint>(
  deck: DecodedDeck,
  cardPool: T[]
): {
  /** null when neither the code nor its cards tell the faction */
  factionId: DeckFactionId | null;
  cards: Array<{ blueprint: T; copies: number }>;
} => {
  // foil and regular copies of a card are separate entries of the code
  const copiesByBlueprint = new Map<string, number>();
  for (const { blueprintId, copies } of deck.cards) {
    copiesByBlueprint.set(
      blueprintId,
      (copiesByBlueprint.get(blueprintId) ?? 0) + copies
    );
  }

  const cards = [...copiesByBlueprint].flatMap(([blueprintId, copies]) => {
    const blueprint = cardPool.find(card => card.id === blueprintId);
    if (!blueprint) return [];
    const maxCopies = MAX_DECK_COPIES_PER_KIND[blueprint.kind];
    return [{ blueprint, copies: Math.min(copies, maxCopies) }];
  });

  return { factionId: deck.factionId ?? guessFaction(cards), cards };
};

export type DeckImport = {
  name: string;
  factionId: DeckFactionId;
  /** the cards of the player's collection to put in the deck */
  cards: Array<{ cardId: CardId; copies: number }>;
};

export type DeckImportPreview = Omit<DeckImport, 'factionId'> & {
  /** null when neither the code nor its cards tell the faction */
  factionId: DeckFactionId | null;
  size: number;
  /** the cards of the code the player doesn't own enough copies of */
  missing: Array<{ blueprint: CardBlueprint; copies: number }>;
};

/** Finds the cards of a decoded deck in the player's collection, foil copies first. */
export const resolveDeckImport = (
  deck: DecodedDeck,
  collection: Array<{
    id: CardId;
    blueprintId: string;
    isFoil: boolean;
    copiesOwned: number;
  }>,
  cardPool: CardBlueprint[]
): DeckImportPreview => {
  const { factionId, cards: wanted } = resolveDeckCards(deck, cardPool);

  const cards: DeckImport['cards'] = [];
  const missing: DeckImportPreview['missing'] = [];
  for (const { blueprint, copies } of wanted) {
    let remaining = copies;
    const owned = collection
      .filter(card => card.blueprintId === blueprint.id)
      .sort((a, b) => Number(b.isFoil) - Number(a.isFoil));
    for (const card of owned) {
      const used = Math.min(remaining, card.copiesOwned);
      if (used <= 0) continue;
      cards.push({ cardId: card.id, copies: used });
      remaining -= used;
    }
    if (remaining > 0) missing.push({ blueprint, copies: remaining });
  }

  return {
    name: deck.name,
    factionId,
    size: wanted.reduce((acc, card) => acc + card.copies, 0),
    cards,
    missing
  };
};
