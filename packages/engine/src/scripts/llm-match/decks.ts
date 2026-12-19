import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeckFactionId, type DeckFactionId } from '../../card/factions/factions';
import { CARDS_DICTIONARY } from '../../card/sets';
import { StandardDeckValidator } from '../../card/validators/standard.validator';

// npm scripts run from the root of the package
const PREMADE_DECKS_PATH = path.resolve('../api/src/convex/deck/premadeDecks.ts');
const GUIDES_DIR = path.resolve('src/scripts/llm-match/guides');

export type MatchDeck = {
  name: string;
  factionId: DeckFactionId | null;
  copies: Record<string, number>;
  // the strategy guide given to an LLM playing this deck
  guide: string | null;
};

type PremadeDeck = {
  id: string;
  factionId: DeckFactionId;
  mainDeck: Array<{ blueprintId: string; copies: number }>;
};

// loaded at runtime: the api package depends on the engine, so a static import would be circular
const loadPremadeDecks = async (): Promise<PremadeDeck[]> =>
  // @ts-expect-error the tsconfig targets bundlers without dynamic imports, but tsx supports them
  (await import(pathToFileURL(PREMADE_DECKS_PATH).href)).premadeDecks;

const readGuide = (filePath: string) =>
  fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8').trim() : null;

const deckValidator = new StandardDeckValidator<null>({ cardPool: CARDS_DICTIONARY });

export const getDeckErrors = ({ name, factionId, copies }: MatchDeck): string[] => {
  const cards = Object.entries(copies);
  const invalidCopies = cards.filter(
    ([, count]) => !Number.isInteger(count) || count < 1
  );
  if (invalidCopies.length) {
    return invalidCopies.map(
      ([id]) => `"${id}" needs a whole number of copies, at least 1.`
    );
  }
  const validation = deckValidator.validate({
    id: name,
    name,
    factionId,
    isEqual: (first, second) => first.blueprintId === second.blueprintId,
    cards: cards.map(([blueprintId, count]) => ({
      blueprintId,
      copies: count,
      meta: null
    }))
  });
  if (validation.result === 'success') return [];
  return validation.violations
    .filter(violation => factionId || violation.type !== 'missing_faction')
    .map(violation => violation.reason);
};

const validate = (deck: MatchDeck) => {
  const errors = getDeckErrors(deck);
  if (errors.length) {
    throw new Error(`Invalid deck "${deck.name}": ${errors.join(' ')}`);
  }
};

/**
 * A deck is either the id of a premade deck, or the path of a JSON file:
 * { "factionId": "SONGHAI", "cards": { "kaleos-xaan": 1, ... } }, or only the cards.
 * The guide is guides/<deck id>.md for a premade deck, <file name>.md next to a JSON file.
 */
export const loadDeck = async (idOrPath: string): Promise<MatchDeck> => {
  let deck: MatchDeck;
  if (idOrPath.endsWith('.json')) {
    const content = JSON.parse(fs.readFileSync(idOrPath, 'utf8'));
    const factionId = content.cards ? (content.factionId ?? null) : null;
    if (factionId && !isDeckFactionId(factionId)) {
      throw new Error(`Unknown faction "${factionId}" in ${idOrPath}`);
    }
    deck = {
      name: path.basename(idOrPath, '.json'),
      factionId,
      copies: content.cards ?? content,
      guide: readGuide(idOrPath.replace(/\.json$/, '.md'))
    };
  } else {
    const premadeDecks = await loadPremadeDecks();
    const premade = premadeDecks.find(d => d.id === idOrPath);
    if (!premade) {
      const ids = premadeDecks.map(d => d.id).join(', ');
      throw new Error(`Unknown deck "${idOrPath}". Use a .json file or one of: ${ids}`);
    }
    deck = {
      name: premade.id,
      factionId: premade.factionId,
      copies: Object.fromEntries(premade.mainDeck.map(c => [c.blueprintId, c.copies])),
      guide: readGuide(path.join(GUIDES_DIR, `${premade.id}.md`))
    };
  }
  validate(deck);
  return deck;
};

export const toPlayerDeck = (deck: MatchDeck) => ({
  factionId: deck.factionId,
  cards: Object.entries(deck.copies).flatMap(([blueprintId, copies]) =>
    Array.from({ length: copies }, () => ({ blueprintId, isFoil: false }))
  )
});
