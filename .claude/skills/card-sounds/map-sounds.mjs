// Fills the `sounds` of card blueprints with the sounds of Duelyst cards. Usage: see HELP below.
import fs from 'node:fs';
import path from 'node:path';
import { clientAssetsDir, label, runMapper } from './duelyst-mapper.mjs';

const HELP = `node .claude/skills/card-sounds/map-sounds.mjs [--force] [card[=duelyst card] ...]

  (no card)              list the cards without sounds, each with its Duelyst match or the nearest names
  chronomancer           give a card the sounds of the Duelyst card of the same name
  chronomancer=duskweaver
                         give it the sounds of another Duelyst card, by name or identifier
  --all                  give every card without sounds the ones of its match, when it has one
  --force                replace the sounds of cards that already have some

Cards are named by blueprint id, or by path when an id isn't enough: tutorial/minions/sunbreaker`;

const sfxDir = path.join(clientAssetsDir, 'sfx');
const sfxIds = new Set(fs.readdirSync(sfxDir).map(file => path.parse(file).name));

const MINION_SOUNDS = ['play', 'attack', 'dealDamage', 'takeDamage', 'death'];
const OTHER_SOUNDS = ['play'];

runMapper({
  help: HELP,
  field: 'sounds',
  kinds: ['MINION', 'SPELL', 'ARTIFACT', 'SECRET'],
  duelystCards: JSON.parse(
    fs.readFileSync(new URL('./duelyst-sounds.json', import.meta.url), 'utf8')
  ),
  // a minion needs the sounds of a unit
  candidatesFor: (card, duelystCards) =>
    duelystCards.filter(
      candidate => (candidate.type === 'Unit') === (card.kind === 'MINION')
    ),
  toLines: (card, duelystCard) => {
    const keys = card.kind === 'MINION' ? MINION_SOUNDS : OTHER_SOUNDS;
    return keys.map((key, i) => {
      const id = duelystCard.sounds[key];
      if (!id) throw new Error(`${label(duelystCard)} has no ${key} sound`);
      if (!sfxIds.has(id)) throw new Error(`${id} has no file in ${sfxDir}`);
      return `    ${key}: '${id}'${i < keys.length - 1 ? ',' : ''}`;
    });
  }
});
