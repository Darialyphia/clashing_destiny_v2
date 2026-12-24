/**
 * Sends the current version of every card to Convex, which records those that changed since the last time.
 * Part of the `deploy` script. Arguments are passed on to `convex run`, e.g. `--prod`.
 */
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { CARD_SETS, RARITIES } from '@game/engine/src/card/card.enums';
import { takeCardSnapshot } from '@game/engine/src/card/card-snapshot';

const run = promisify(execFile);

// `convex run` only takes its arguments from the command line, that Windows limits to 32k characters
const MAX_BATCH_LENGTH = 20_000;

const convexCli = path.join(
  path.dirname(require.resolve('convex/package.json')),
  'bin/main.js'
);

const cards = Object.values(CARDS_DICTIONARY)
  // the tutorial has its own version of the cards, and a card that is neither collectable nor a token isn't in the game yet
  .filter(card => card.setId !== CARD_SETS.TUTORIAL)
  .filter(card => card.collectable || card.rarity === RARITIES.TOKEN)
  .map(card => ({ cardId: card.id, snapshot: takeCardSnapshot(card) }));

const batches: (typeof cards)[] = [];
let batchLength = Infinity;
for (const card of cards) {
  // quotes are escaped on the command line
  const length = JSON.stringify(JSON.stringify(card)).length;
  if (batchLength + length > MAX_BATCH_LENGTH) {
    batches.push([]);
    batchLength = 0;
  }
  batches[batches.length - 1].push(card);
  batchLength += length;
}

const main = async () => {
  // batches don't share any card, so they can be recorded in any order
  await Promise.all(
    batches.map(batch =>
      run(process.execPath, [
        convexCli,
        'run',
        'balance:recordCards',
        JSON.stringify({ cards: batch }),
        ...process.argv.slice(2)
      ])
    )
  );

  console.log(`Recorded ${cards.length} cards in ${batches.length} batches`);
};

main().catch(error => {
  // the message of the error is the whole command: stderr says what went wrong
  console.error(error.stderr || error);
  process.exitCode = 1;
});
