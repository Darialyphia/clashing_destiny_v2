// Fills the `sounds` of card blueprints with the sounds of Duelyst cards. Usage: see HELP below.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HELP = `node .claude/skills/card-sounds/map-sounds.mjs [--force] [card[=duelyst card] ...]

  (no card)              list the cards without sounds, each with its Duelyst match or the nearest names
  chronomancer           give a card the sounds of the Duelyst card of the same name
  chronomancer=duskweaver
                         give it the sounds of another Duelyst card, by name or identifier
  --all                  give every card without sounds the ones of its match, when it has one
  --force                replace the sounds of cards that already have some

Cards are named by blueprint id, or by path when an id isn't enough: tutorial/minions/sunbreaker`;

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const setsDir = path.join(root, 'packages/engine/src/card/sets');
const sfxDir = path.join(root, 'packages/client/src/assets/sfx');

const MINION_SOUNDS = ['play', 'attack', 'dealDamage', 'takeDamage', 'death'];
const OTHER_SOUNDS = ['play'];
const NEAREST_COUNT = 5;

const normalize = text => (text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const unique = list => [...new Set(list)];

const duelystCards = JSON.parse(
  fs.readFileSync(path.join(here, 'duelyst-sounds.json'), 'utf8')
);
const sfxIds = new Set(fs.readdirSync(sfxDir).map(file => path.parse(file).name));

const ourCards = fs
  .readdirSync(setsDir, { recursive: true })
  .map(file => file.replaceAll('\\', '/'))
  .filter(file => file.endsWith('.ts'))
  .flatMap(file => {
    const source = fs.readFileSync(path.join(setsDir, file), 'utf8');
    // top-level fields only: abilities are indented further
    const kind = source.match(/^ {2}kind: CARD_KINDS\.(\w+)/m)?.[1];
    if (!kind || kind === 'LOCATION') return [];
    return {
      file,
      source,
      kind,
      path: file.replace('.ts', ''),
      id: source.match(/^ {2}id: ['"](.+)['"]/m)?.[1],
      name: source.match(/^ {2}name: (['"])(.+)\1/m)?.[2],
      hasSounds: /^ {2}sounds:/m.test(source)
    };
  });

const identifier = duelystCard => duelystCard.id.split('.').pop();
const label = duelystCard => `${duelystCard.name ?? '(unnamed)'} [${duelystCard.id}]`;

/** The Duelyst cards a card can take its sounds from: a minion needs the ones of a unit. */
const candidatesFor = card =>
  duelystCards.filter(
    candidate => (candidate.type === 'Unit') === (card.kind === 'MINION')
  );

const findMatches = (candidates, query) => {
  const wanted = normalize(query);
  const byName = candidates.filter(candidate => normalize(candidate.name) === wanted);
  const matches = byName.length
    ? byName
    : candidates.filter(
        candidate =>
          normalize(identifier(candidate)) === wanted ||
          normalize(candidate.id) === wanted
      );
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

/** The one Duelyst card `query` names. Throws when there is none, or several that sound different. */
const resolveDuelystCard = (card, query) => {
  const candidates = candidatesFor(card);
  const matches = findMatches(candidates, query);
  if (!matches.length) {
    throw new Error(`no Duelyst card "${query}". Nearest: ${nearest(candidates, query)}`);
  }
  if (unique(matches.map(match => JSON.stringify(match.sounds))).length > 1) {
    throw new Error(
      `several Duelyst cards "${query}", pass an identifier: ${matches.map(label).join(', ')}`
    );
  }
  return matches[0];
};

const applySounds = (card, duelystCard) => {
  const keys = card.kind === 'MINION' ? MINION_SOUNDS : OTHER_SOUNDS;
  for (const key of keys) {
    const id = duelystCard.sounds[key];
    if (!id) throw new Error(`${label(duelystCard)} has no ${key} sound`);
    if (!sfxIds.has(id)) throw new Error(`${id} has no file in ${sfxDir}`);
  }
  const eol = card.source.includes('\r\n') ? '\r\n' : '\n';
  const fields = keys.map(key => `    ${key}: '${duelystCard.sounds[key]}'`);
  const block = ['  sounds: {', fields.join(`,${eol}`), '  },', ''].join(eol);
  const withoutSounds = card.source.replace(/^ {2}sounds: \{[\s\S]*?^ {2}\},?\r?\n/m, '');
  fs.writeFileSync(
    path.join(setsDir, card.file),
    withoutSounds.replace(/^ {2}kind: CARD_KINDS/m, kind => block + kind)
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
  const missing = ourCards.filter(card => !card.hasSounds);
  for (const card of missing) {
    try {
      console.log(`${card.path}: matches ${label(resolveDuelystCard(card, card.name))}`);
    } catch (error) {
      console.log(`${card.path}: ${error.message}`);
    }
  }
  console.log(`${missing.length} of ${ourCards.length} cards have no sounds`);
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
  console.log(HELP);
  process.exit(flags.includes('--help') ? 0 : 1);
}
if (flags.includes('--all')) {
  requests.push(
    ...ourCards
      .filter(card => !card.hasSounds)
      .map(card => ({ ours: card.path, duelyst: '' }))
  );
} else if (!requests.length) {
  listMissing();
}

for (const { ours, duelyst } of requests) {
  try {
    const card = findOurCard(ours);
    if (card.hasSounds && !flags.includes('--force')) {
      throw new Error('already has sounds, pass --force to replace them');
    }
    const duelystCard = resolveDuelystCard(card, duelyst || card.name);
    applySounds(card, duelystCard);
    console.log(`OK      ${card.path} <- ${label(duelystCard)}`);
  } catch (error) {
    console.log(`SKIPPED ${ours}: ${error.message}`);
    process.exitCode = 1;
  }
}
