// Shared by map-sounds.mjs and card-fx/map-fx.mjs: matches our cards with Duelyst ones and fills a blueprint field.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const setsDir = path.join(root, 'packages/engine/src/card/sets');
export const clientAssetsDir = path.join(root, 'packages/client/src/assets');

const NEAREST_COUNT = 5;

const normalize = text => (text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const unique = list => [...new Set(list)];

const readCards = (field, kinds) =>
  fs
    .readdirSync(setsDir, { recursive: true })
    .map(file => file.replaceAll('\\', '/'))
    .filter(file => file.endsWith('.ts'))
    .flatMap(file => {
      const source = fs.readFileSync(path.join(setsDir, file), 'utf8');
      // top-level fields only: abilities are indented further
      const kind = source.match(/^ {2}kind: CARD_KINDS\.(\w+)/m)?.[1];
      if (!kinds.includes(kind)) return [];
      return {
        file,
        source,
        kind,
        path: file.replace('.ts', ''),
        id: source.match(/^ {2}id: ['"](.+)['"]/m)?.[1],
        name: source.match(/^ {2}name: (['"])(.+)\1/m)?.[2],
        hasField: new RegExp(`^ {2}${field}:`, 'm').test(source)
      };
    });

const identifier = duelystCard => duelystCard.id.split('.').pop();
export const label = duelystCard =>
  `${duelystCard.name ?? '(unnamed)'} [${duelystCard.id}]`;

const findMatches = (candidates, query) => {
  const wanted = normalize(query);
  const hasIdentifier = candidate =>
    normalize(identifier(candidate)) === wanted || normalize(candidate.id) === wanted;
  const byName = candidates.filter(candidate => normalize(candidate.name) === wanted);
  const byBoth = byName.filter(hasIdentifier);
  const matches =
    [byBoth, byName].find(list => list.length) ?? candidates.filter(hasIdentifier);
  // tutorial and generated copies of a card come after the card itself
  const real = matches.filter(match => !match.set.startsWith('misc/'));
  return real.length ? real : matches;
};

const distance = (a, b) => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    row = next;
  }
  return row[b.length];
};

const nearest = (candidates, query) => {
  const wanted = normalize(query);
  const score = text => {
    const normalized = normalize(text);
    if (!normalized) return Infinity;
    if (normalized.includes(wanted)) return 0;
    return distance(wanted, normalized) / Math.max(wanted.length, normalized.length);
  };
  const seen = new Set();
  return candidates
    .map(candidate => ({
      candidate,
      score: Math.min(score(candidate.name), score(identifier(candidate)))
    }))
    .sort((a, b) => a.score - b.score)
    .map(({ candidate }) => candidate)
    .filter(({ id, name }) => !seen.has(name ?? id) && seen.add(name ?? id))
    .slice(0, NEAREST_COUNT)
    .map(label)
    .join(', ');
};

/**
 * Runs the command line of a mapping script.
 * @param field the blueprint field to fill
 * @param kinds the kinds of cards that have it
 * @param duelystCards the Duelyst cards, each with its own `field`
 * @param candidatesFor the Duelyst cards a card can be mapped to
 * @param toLines the lines inside the field's braces, indented. Throws when the Duelyst card can't be used
 * @param getImport what the lines need imported in the blueprint of a card, if anything
 */
export const runMapper = ({
  help,
  field,
  kinds,
  duelystCards,
  candidatesFor,
  toLines,
  getImport
}) => {
  const ourCards = readCards(field, kinds);

  /** The one Duelyst card `query` names. Throws when there is none, or several whose field differs. */
  const resolveDuelystCard = (card, query) => {
    const candidates = candidatesFor(card, duelystCards);
    const matches = findMatches(candidates, query);
    if (!matches.length) {
      throw new Error(
        `no Duelyst card "${query}". Nearest: ${nearest(candidates, query)}`
      );
    }
    if (unique(matches.map(match => JSON.stringify(match[field]))).length > 1) {
      throw new Error(
        `several Duelyst cards "${query}", pass an identifier: ${matches.map(label).join(', ')}`
      );
    }
    return matches[0];
  };

  const addImport = (card, source, eol) => {
    const { name, from } = getImport(card);
    if (new RegExp(`^import .*\\b${name}\\b`, 'm').test(source)) return source;
    const last = [...source.matchAll(/^import [^;]*;\r?\n/gm)].at(-1);
    const end = last.index + last[0].length;
    return `${source.slice(0, end)}import { ${name} } from '${from}';${eol}${source.slice(end)}`;
  };

  const applyField = (card, duelystCard) => {
    const eol = card.source.includes('\r\n') ? '\r\n' : '\n';
    const block = [`  ${field}: {`, ...toLines(card, duelystCard), '  },', ''].join(eol);
    const source = card.source
      .replace(new RegExp(`^ {2}${field}: \\{[\\s\\S]*?^ {2}\\},?\\r?\\n`, 'm'), '')
      .replace(/^ {2}kind: CARD_KINDS/m, kind => block + kind);
    fs.writeFileSync(
      path.join(setsDir, card.file),
      getImport ? addImport(card, source, eol) : source
    );
  };

  const findOurCard = query => {
    const cards = ourCards.filter(card => card.path === query || card.id === query);
    if (cards.length === 1) return cards[0];
    const loose = ourCards.filter(card =>
      [card.id, card.name, path.basename(card.path)].some(
        text => normalize(text) === normalize(query)
      )
    );
    if (loose.length === 1) return loose[0];
    if (!loose.length) throw new Error(`no card "${query}" in ${setsDir}`);
    throw new Error(
      `several cards "${query}", pass a path: ${loose.map(c => c.path).join(', ')}`
    );
  };

  const listMissing = () => {
    const missing = ourCards.filter(card => !card.hasField);
    for (const card of missing) {
      try {
        const duelystCard = resolveDuelystCard(card, card.name);
        toLines(card, duelystCard);
        console.log(`${card.path}: matches ${label(duelystCard)}`);
      } catch (error) {
        console.log(`${card.path}: ${error.message}`);
      }
    }
    console.log(`${missing.length} of ${ourCards.length} cards have no ${field}`);
  };

  const args = process.argv.slice(2);
  const flags = args.filter(arg => arg.startsWith('-'));
  const requests = args
    .filter(arg => !arg.startsWith('-'))
    .map(arg => {
      const [ours, ...duelyst] = arg.split('=');
      return { ours: ours.trim(), duelyst: duelyst.join('=').trim() };
    });

  if (flags.some(flag => !['--all', '--force'].includes(flag))) {
    console.log(help);
    process.exit(flags.includes('--help') ? 0 : 1);
  }
  if (flags.includes('--all')) {
    requests.push(
      ...ourCards
        .filter(card => !card.hasField)
        .map(card => ({ ours: card.path, duelyst: '' }))
    );
  } else if (!requests.length) {
    listMissing();
  }

  for (const { ours, duelyst } of requests) {
    try {
      const card = findOurCard(ours);
      if (card.hasField && !flags.includes('--force')) {
        throw new Error(`already has ${field}, pass --force to replace them`);
      }
      const duelystCard = resolveDuelystCard(card, duelyst || card.name);
      applyField(card, duelystCard);
      console.log(`OK      ${card.path} <- ${label(duelystCard)}`);
    } catch (error) {
      console.log(`SKIPPED ${ours}: ${error.message}`);
      process.exitCode = 1;
    }
  }
};
