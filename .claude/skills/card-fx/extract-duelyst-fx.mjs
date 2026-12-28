// Writes duelyst-fx.json from a clone of https://github.com/open-duelyst/duelyst
// Usage: node .claude/skills/card-fx/extract-duelyst-fx.mjs <path to the clone>
import fs from 'node:fs';
import Module, { createRequire } from 'node:module';
import path from 'node:path';

const clone = process.argv[2];
if (!clone) {
  console.log('pass the path to a clone of open-duelyst');
  process.exit(1);
}
const app = path.resolve(clone, 'app');

// the data files only need underscore for `isArray`: the clone works without its node_modules
const load = Module._load;
Module._load = (request, ...rest) =>
  request === 'underscore' ? { isArray: Array.isArray } : load(request, ...rest);
const require = createRequire(import.meta.url);
const RSX = require(path.join(app, 'data/resources.js'));
const FX = require(path.join(app, 'data/fx.js'));
const names = JSON.parse(
  fs.readFileSync(path.join(app, 'localization/locales/en/cards.json'), 'utf8')
);

const LISTS = { cast: 'SpellCastFX', applied: 'SpellAppliedFX' };
// sprites that stay in place. The others are stretched or moved between two spaces
const STATIC_TYPES = [undefined, 'Decal'];
// Duelyst draws its sprites twice as large, but not their offsets
const SCALE = 2;
// from there, a light reaches the whole board wherever it is
const BOARD_RADIUS = 1000;
// what the particles of a file look like, when the effect doesn't give them a color
const PARTICLE_COLORS = { pixelpuff: ['#fff3d6', '#e8d4a3', '#a8946b'] };
const HANDLED_KEYS = [
  'type',
  'spriteIdentifier',
  'offset',
  'color',
  'flippedX',
  'flippedY',
  'rotation',
  'reverse',
  'blendSrc',
  'blendDst',
  'zOrder',
  'autoZOrderOffset',
  'emitFX',
  'impactFX',
  'impactAtStart',
  'impactAtEnd'
];

const asList = value => (value === undefined ? [] : [value].flat());

const toHex = ({ r, g, b }) =>
  `#${[r, g, b].map(channel => Number(channel).toString(16).padStart(2, '0')).join('')}`;

const toOffset = offset =>
  offset && (offset.x || offset.y)
    ? { x: offset.x / SCALE, y: offset.y / SCALE }
    : undefined;
const mix = ({ r, g, b }, other, amount) =>
  toHex(
    Object.fromEntries(
      Object.entries({ r, g, b }).map(([channel, value]) => [
        channel,
        Math.round(value + (other - value) * amount)
      ])
    )
  );
const toMilliseconds = seconds => seconds && Math.round(seconds * 1000);

/** What isn't a sprite but has an equivalent. A light without a duration lasts as long as the sprite before it. */
const toOther = ({ type, plistFile, color, radius, duration, offset }) => {
  if (type === 'Light') {
    return {
      type: 'light',
      color: color ? toHex(color) : '#ffffff',
      duration: toMilliseconds(duration),
      radius: radius < BOARD_RADIUS ? radius / SCALE : undefined
    };
  }
  if (type === 'Vortex') {
    return {
      type: 'distortion',
      shape: 'vortex',
      radius: radius / SCALE,
      duration: toMilliseconds(duration),
      color: color && toHex(color),
      offset: toOffset(offset)
    };
  }
  const colors = color
    ? [mix(color, 255, 0.6), toHex(color), mix(color, 0, 0.35)]
    : PARTICLE_COLORS[plistFile && path.parse(plistFile).name];
  return colors && plistFile ? { type: 'particles', colors } : null;
};

const resourcesByName = new Map(
  Object.values(RSX)
    .filter(resource => resource?.name)
    .map(resource => [resource.name, resource])
);

/** The layers of an effect. What we have no equivalent for is added to `skipped`. */
const toLayers = (effect, skipped) => {
  const nested = [...asList(effect.emitFX), ...asList(effect.impactFX)].flatMap(child =>
    toLayers(child, skipped)
  );
  const other = toOther(effect);
  if (other) return [other, ...nested];
  const [name] = asList(effect.spriteIdentifier);
  if (!STATIC_TYPES.includes(effect.type)) {
    skipped.add(effect.type);
    return nested;
  }
  if (!name) {
    if (effect.plistFile) skipped.add('Particles');
    return nested;
  }
  const resource = resourcesByName.get(name);
  if (!resource?.framePrefix) {
    skipped.add(`image ${name}`);
    return nested;
  }
  Object.keys(effect)
    .filter(key => !HANDLED_KEYS.includes(key))
    .forEach(key => skipped.add(key));

  const { offset, color } = effect;
  const sprite = {
    sprite: path.parse(resource.plist).name,
    framePrefix: resource.framePrefix,
    offset: toOffset(offset),
    tint: color && toHex(color),
    flipX: effect.flippedX || undefined,
    flipY: effect.flippedY || undefined,
    rotation: effect.rotation || undefined,
    reverse: effect.reverse || undefined,
    additive: effect.blendDst === 'ONE' || undefined,
    behind: effect.zOrder < 0 || effect.autoZOrderOffset < 0 || undefined
  };
  return [sprite, ...nested];
};

const toCard = ({ id, name, set, resources }) => {
  const skipped = new Set();
  const fx = {};
  for (const [key, duelystKey] of Object.entries(LISTS)) {
    // like Duelyst: the last resource that has the list wins
    const list = resources.map(resource => resource?.[duelystKey]).findLast(Boolean);
    const layers = asList(list).flatMap(effect => toLayers(effect, skipped));
    // like Duelyst: one light per place, the last one
    const light = layers.findLast(({ type }) => type === 'light');
    const kept = layers.filter(layer => layer.type !== 'light' || layer === light);
    if (kept.length) fx[key] = kept;
  }
  return { id, name, set, fx, skipped: skipped.size ? [...skipped] : undefined };
};

const factoryDir = path.join(app, 'sdk/cards/factory');
const cards = fs
  .readdirSync(factoryDir, { recursive: true })
  .map(file => file.replaceAll('\\', '/'))
  .filter(file => file.endsWith('.coffee'))
  .flatMap(file =>
    fs
      .readFileSync(path.join(factoryDir, file), 'utf8')
      .split(/^ {4}if \(?identifier (?:==|is) /m)
      .slice(1)
      .flatMap(block => {
        const id = block.match(/^Cards\.(Spell\.\w+)/)?.[1];
        if (!id) return [];
        const nameKey = block.match(/card\.name = i18next\.t\(["']cards\.(\w+)/)?.[1];
        const ids = block.match(/^ {6}card\.setFXResource\(\[?([^\])]*)/m)?.[1] ?? '';
        return {
          id,
          name: names[nameKey],
          set: file.replace('.coffee', ''),
          resources: [...ids.matchAll(/["']FX\.([\w.]+)["']/g)].map(([, resourceId]) =>
            resourceId.split('.').reduce((data, key) => data?.[key], FX)
          )
        };
      })
  );

// effects whose card is gone from the factory
const cardIds = new Set(cards.map(card => card.id));
const orphans = Object.entries(FX.Cards.Spell)
  .map(([key, resource]) => ({ id: `Spell.${key}`, set: 'fx', resources: [resource] }))
  .filter(orphan => !cardIds.has(orphan.id));

const lines = [...cards, ...orphans].map(card => JSON.stringify(toCard(card)));
fs.writeFileSync(
  new URL('./duelyst-fx.json', import.meta.url),
  `[\n${lines.join(',\n')}\n]\n`
);
console.log(`${lines.length} spells`);
