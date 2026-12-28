// Fills the `fx` of spell and secret blueprints with the effects of Duelyst spells. Usage: see HELP below.
import fs from 'node:fs';
import path from 'node:path';
import { clientAssetsDir, label, runMapper } from '../card-sounds/duelyst-mapper.mjs';

const HELP = `node .claude/skills/card-fx/map-fx.mjs [--force] [card[=duelyst spell] ...]

  (no card)              list the spells and secrets without fx, each with its Duelyst match or the nearest names
  true-strike            give a card the fx of the Duelyst spell of the same name
  punish=true-strike     give it the fx of another Duelyst spell, by name or identifier
  --all                  give every card without fx the ones of its match, when it has one
  --force                replace the fx of cards that already have some, with their castAt, applyTo and impactAt

Cards are named by blueprint id, or by path when an id isn't enough: core/spells/true-strike`;

const PRINT_WIDTH = 90;

const fxDir = path.join(clientAssetsDir, 'fx');

const readTags = sprite => {
  const file = path.join(fxDir, `${sprite}.json`);
  if (!fs.existsSync(file) || !fs.existsSync(path.join(fxDir, `${sprite}.png`))) {
    throw new Error(`${sprite} has no .json and .png in ${fxDir}`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')).meta.frameTags.map(tag => tag.name);
};

/** fx_impactredbig_ is the tag impactredbig, f6_flashfreeze_idle_ is idle, and a lone or main animation is default. */
const findAnimation = ({ sprite, framePrefix }) => {
  const tags = readTags(sprite);
  if (tags.length === 1) return tags[0];
  const animation = framePrefix.replace(/^fx_/, '').replace(/_$/, '');
  const tag =
    tags.find(name => animation === name || animation.endsWith(`_${name}`)) ??
    tags.find(name => name === 'default');
  if (!tag)
    throw new Error(`${sprite} has no tag for ${framePrefix}: ${tags.join(', ')}`);
  return tag;
};

const toLiteral = value => {
  if (typeof value === 'string') return `'${value}'`;
  if (typeof value !== 'object') return String(value);
  return `{ ${Object.entries(value)
    .map(([key, child]) => `${key}: ${toLiteral(child)}`)
    .join(', ')} }`;
};

/** formatted the way prettier does */
const spriteLines = ({ framePrefix, sprite, ...options }) => {
  const layer = {
    sprite,
    animation: findAnimation({ sprite, framePrefix }),
    ...options
  };
  const inline = `        ${toLiteral(layer)}`;
  if (inline.length < PRINT_WIDTH) return [inline];
  const fields = Object.entries(layer).map(
    ([key, value]) => `          ${key}: ${toLiteral(value)}`
  );
  return ['        {', ...separate(fields.map(field => [field])), '        }'];
};

/** puts a comma after each group of lines but the last */
const separate = groups =>
  groups.flatMap((lines, i) =>
    i === groups.length - 1 ? lines : [...lines.slice(0, -1), `${lines.at(-1)},`]
  );

const listLines = (key, lines) => {
  const inline = `      ${key}: [${lines[0].trim()}]`;
  if (lines.length === 1 && inline.length <= PRINT_WIDTH) return [inline];
  return [`      ${key}: [`, ...lines, '      ]'];
};

// how each kind of card plays its sprites
const HOOKS = {
  SPELL: { name: 'play', helper: 'spriteFx' },
  SECRET: { name: 'trigger', helper: 'secretSpriteFx' }
};

runMapper({
  help: HELP,
  field: 'fx',
  kinds: ['SPELL', 'SECRET'],
  duelystCards: JSON.parse(
    fs.readFileSync(new URL('./duelyst-fx.json', import.meta.url), 'utf8')
  ),
  candidatesFor: (_card, duelystCards) => duelystCards,
  getImport: card => ({
    name: HOOKS[card.kind].helper,
    from: `${'../'.repeat(card.path.split('/').length)}sprite-fx`
  }),
  toLines: (card, duelystCard) => {
    const lists = Object.entries(duelystCard.fx);
    if (!lists.length) throw new Error(`${label(duelystCard)} has no fx in Duelyst`);
    const { name, helper } = HOOKS[card.kind];
    return [
      `    ${name}: ${helper}({`,
      ...separate(
        lists.map(([key, sprites]) => listLines(key, separate(sprites.map(spriteLines))))
      ),
      '    })'
    ];
  }
});
