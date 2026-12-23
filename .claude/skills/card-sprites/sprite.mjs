// Renders minion sprites from 3D models, checks them and installs them in the game. Usage: see HELP below.
import { fork, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createAnimator, saveCloth } from './lib/animation.mjs';
import { PALETTE, toRgb } from './lib/palette.mjs';
import { readPng, writePng } from './lib/png.mjs';
import { HEIGHT, WIDTH } from './lib/renderer.mjs';

const HELP = `node .claude/skills/card-sprites/sprite.mjs <command> <character> [...]

  render <character> [clip ...]     render clips (default: all) and write a contact sheet of each
  zoom <character> <clip> <frames> [x,y,width,height]
                                    enlarge some frames, e.g. zoom dawnbell-warden attack 9,10,11 20,40,60,60
  lineup <character> [card ...]     its first breathing frame beside sprites of the game
  check <character>                 look for what breaks a sprite in the game, and compare with the installed one
  export <character> [--force] [--to <folder>]
                                    build the .aseprite, .png and .json with Aseprite, in the game's assets by default
                                    --force replaces files that are already there

Characters are the folders of characters/. Images are written to out/<character>/, which git ignores.
Aseprite is found through ASEPRITE_PATH, then .mcp.json, then the usual install folders.`;

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const installedDir = path.join(root, 'packages/client/src/assets/cards/minions');

// the order of the tags in the sheets of the game
const CLIPS = ['attack', 'breathing', 'death', 'hit', 'idle', 'run'];
const LOOPS = ['breathing', 'idle', 'run'];
const DURATION = 64;
const READY_CLOTH = 'ready-cloth.json';

const fail = message => {
  console.error(message);
  process.exit(1);
};
const inOut = (id, file) => path.join(here, 'out', id, file);
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

const loadCharacter = async id => {
  const file = path.join(here, 'characters', id ?? '', 'index.mjs');
  if (!id || !fs.existsSync(file)) {
    const known = fs.readdirSync(path.join(here, 'characters')).join(', ');
    fail(`Unknown character "${id ?? ''}". Known: ${known}`);
  }
  return (await import(pathToFileURL(file))).default;
};
const loadFrames = (id, clip) => {
  const file = inOut(id, `${clip}.json`);
  if (!fs.existsSync(file)) fail(`${clip} is not rendered yet: run render ${id}`);
  return readJson(file);
};

/**
 * Images
 */

const BACKDROP = [110, 118, 126];
const GAP = 4;
const GAP_COLOR = [40, 40, 40];

const colorAt = (frame, x, y) => {
  const letter = frame[y * WIDTH + x];
  return letter === '.' ? null : toRgb(letter);
};

/** a grid of pictures { width, height, get(x, y): color or null } */
const writeSheet = (file, pictures, { scale, columns }) => {
  const cellWidth = Math.max(...pictures.map(({ width }) => width)) * scale + GAP;
  const cellHeight = Math.max(...pictures.map(({ height }) => height)) * scale + GAP;
  const rows = Math.ceil(pictures.length / columns);
  writePng(file, columns * cellWidth, rows * cellHeight, (px, py) => {
    const n = Math.floor(py / cellHeight) * columns + Math.floor(px / cellWidth);
    const x = Math.floor((px % cellWidth) / scale);
    const y = Math.floor((py % cellHeight) / scale);
    const picture = pictures[n];
    if (!picture || x >= picture.width || y >= picture.height) return GAP_COLOR;
    return picture.get(x, y) ?? BACKDROP;
  });
  console.log(path.relative(process.cwd(), file) || file);
};
const crop = (frame, [left, top, width, height]) => ({
  width,
  height,
  get: (x, y) => colorAt(frame, left + x, top + y)
});
const wholeFrame = [0, 0, WIDTH, HEIGHT];

/**
 * Render
 */

const renderClip = async (id, clip) => {
  const { model, clips } = await loadCharacter(id);
  // breathing leaves the cloth at rest: the other clips start from there
  const readyCloth = clip === 'breathing' ? null : readJson(inOut(id, READY_CLOTH));
  const { frames, cloth } = clips[clip](createAnimator(model, readyCloth));
  if (clip === 'breathing') {
    fs.writeFileSync(inOut(id, READY_CLOTH), JSON.stringify(saveCloth(cloth)));
  }
  fs.writeFileSync(inOut(id, `${clip}.json`), JSON.stringify(frames));
  writeSheet(
    inOut(id, `${clip}.png`),
    frames.map(frame => crop(frame, wholeFrame)),
    { scale: frames.length > 12 ? 4 : 5, columns: frames.length > 12 ? 5 : 4 }
  );
};

// each clip takes seconds: render them side by side
const renderInProcess = (id, clip) =>
  new Promise((resolve, reject) => {
    fork(fileURLToPath(import.meta.url), ['render-clip', id, clip]).on('exit', code =>
      code ? reject(new Error(`${clip} failed`)) : resolve()
    );
  });

const render = async (id, ...only) => {
  const { clips } = await loadCharacter(id);
  const known = Object.keys(clips);
  const unknown = only.filter(clip => !known.includes(clip));
  if (unknown.length)
    fail(`Unknown clip ${unknown.join(', ')}. Clips: ${known.join(', ')}`);
  fs.mkdirSync(inOut(id, ''), { recursive: true });
  const wanted = only.length ? only : known;
  if (wanted.includes('breathing') || !fs.existsSync(inOut(id, READY_CLOTH))) {
    await renderInProcess(id, 'breathing');
  }
  const others = wanted.filter(clip => clip !== 'breathing');
  await Promise.all(others.map(clip => renderInProcess(id, clip)));
};

const zoom = (id, clip, frames, area) => {
  if (!frames) fail(HELP);
  const all = loadFrames(id, clip);
  const region = area ? area.split(',').map(Number) : wholeFrame;
  const pictures = frames
    .split(',')
    .map(n => all[+n] ?? fail(`${clip} has no frame ${n}`));
  writeSheet(
    inOut(id, 'zoom.png'),
    pictures.map(frame => crop(frame, region)),
    {
      scale: Math.max(4, Math.floor(700 / region[2])),
      columns: Math.min(3, pictures.length)
    }
  );
};

/**
 * Installed sprites
 */

const loadInstalled = (card, folder = installedDir) => {
  const file = path.join(folder, card);
  if (!fs.existsSync(`${file}.json`)) return null;
  const data = readJson(`${file}.json`);
  const sheet = readPng(`${file}.png`);
  const frames = data.frames.map(({ filename, frame, duration }) => ({
    name: filename,
    duration,
    width: frame.w,
    height: frame.h,
    get(x, y) {
      const [r, g, b, a] = sheet.get(frame.x + x, frame.y + y);
      return a ? [r, g, b] : null;
    }
  }));
  return { frames, tags: data.meta.frameTags };
};

const DEFAULT_LINEUP = [
  'argeon-highmane',
  'sunbreaker',
  'ironcliffe-guardian',
  'mirage-dancer'
];
const lineup = (id, ...cards) => {
  // every sprite, whatever its canvas, on the same ground line
  const [width, height] = [100, 90];
  const onGround = picture => ({
    width,
    height,
    get(x, y) {
      const px = x + Math.floor((picture.width - width) / 2);
      const py = y + picture.height - 13 - height;
      const isOutside = px < 0 || py < 0 || px >= picture.width || py >= picture.height;
      return isOutside ? null : picture.get(px, py);
    }
  });
  const others = (cards.length ? cards : DEFAULT_LINEUP).map(card => {
    const sprite = loadInstalled(card) ?? fail(`No sprite named ${card}`);
    return sprite.frames.find(({ name }) => name === 'breathing-0');
  });
  const own = crop(loadFrames(id, 'breathing')[0], wholeFrame);
  writeSheet(inOut(id, 'lineup.png'), [own, ...others].map(onGround), {
    ...{ scale: 4, columns: others.length + 1 }
  });
};

/**
 * Check
 */

const countDifferences = (a, b) => [...a].filter((letter, k) => letter !== b[k]).length;
const isSamePicture = (frame, picture) => {
  if (picture.width !== WIDTH || picture.height !== HEIGHT) return false;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (String(colorAt(frame, x, y)) !== String(picture.get(x, y))) return false;
    }
  }
  return true;
};

// how many empty rows most sprites of the game have under their feet
const ROWS_UNDER_FEET = { min: 13, max: 17 };
// where a card on the board shows the number of its influence, behind the sprite
const BADGE = {
  left: WIDTH / 2 + 18,
  right: WIDTH / 2 + 31,
  top: HEIGHT - 45,
  bottom: HEIGHT - 35
};
const MAX_BADGE_COVERAGE = 0.35;

const isColored = letter => letter !== '.' && letter !== '#';
const touchesEdge = frame =>
  [...frame].some((letter, k) => {
    const x = k % WIDTH;
    const y = Math.floor(k / WIDTH);
    const isEdge = x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1;
    return isEdge && isColored(letter);
  });
const getLowestRow = frame =>
  Math.floor([...frame].findLastIndex(letter => letter !== '.') / WIDTH);
const getBadgeCoverage = frame => {
  let covered = 0;
  let total = 0;
  for (let y = BADGE.top; y <= BADGE.bottom; y++) {
    for (let x = BADGE.left; x <= BADGE.right; x++) {
      total++;
      if (frame[y * WIDTH + x] !== '.') covered++;
    }
  }
  return covered / total;
};

const check = id => {
  const rendered = Object.fromEntries(CLIPS.map(clip => [clip, loadFrames(id, clip)]));
  const problems = [];
  for (const [clip, frames] of Object.entries(rendered)) {
    const cut = frames.flatMap((frame, i) => (touchesEdge(frame) ? [i] : []));
    if (cut.length) problems.push(`${clip}: cut by the edge of the canvas on ${cut}`);

    const steps = frames.slice(1).map((frame, i) => countDifferences(frames[i], frame));
    const wrap = countDifferences(frames.at(-1), frames[0]);
    if (LOOPS.includes(clip) && wrap > Math.max(...steps) * 1.25) {
      problems.push(
        `${clip}: jumps when it loops (${wrap}px, ${Math.max(...steps)} at most inside)`
      );
    }
    console.log(`${clip}: ${frames.length} frames, ${frames.length * DURATION}ms`);
  }

  const footRows = [...rendered.breathing, ...rendered.idle].map(getLowestRow);
  const rowsUnderFeet = [...new Set(footRows)].map(row => HEIGHT - 1 - row);
  if (rowsUnderFeet.length > 1) problems.push('the feet move in breathing or idle');
  const { min, max } = ROWS_UNDER_FEET;
  if (rowsUnderFeet.some(count => count < min || count > max)) {
    problems.push(`${rowsUnderFeet} empty rows under the feet, not ${min} to ${max}`);
  }
  const coverage = getBadgeCoverage(rendered.breathing[0]);
  if (coverage > MAX_BADGE_COVERAGE) {
    problems.push(
      `the ready pose hides ${Math.round(coverage * 100)}% of the influence on the board`
    );
  }

  const installed = loadInstalled(id);
  if (!installed) console.log('not installed');
  else {
    const all = CLIPS.flatMap(clip => rendered[clip]);
    const different = all.filter((frame, i) => {
      const other = installed.frames[i];
      return !other || !isSamePicture(frame, other);
    }).length;
    const isIdentical = !different && all.length === installed.frames.length;
    console.log(
      isIdentical
        ? 'identical to the installed sprite'
        : `differs from the installed sprite on ${different} of ${all.length} frames`
    );
  }

  problems.forEach(problem => console.log(`PROBLEM ${problem}`));
  if (problems.length) process.exitCode = 1;
  else console.log('OK');
};

/**
 * Export
 */

const findAseprite = () => {
  const mcp = path.join(root, '.mcp.json');
  const fromMcp = fs.existsSync(mcp)
    ? readJson(mcp).mcpServers?.aseprite?.env?.ASEPRITE_PATH
    : null;
  const candidates = [
    process.env.ASEPRITE_PATH,
    fromMcp,
    'C:/Program Files/Aseprite/Aseprite.exe',
    'C:/Program Files (x86)/Steam/steamapps/common/Aseprite/Aseprite.exe',
    '/Applications/Aseprite.app/Contents/MacOS/aseprite',
    '/usr/bin/aseprite'
  ];
  return (
    candidates.find(file => file && fs.existsSync(file)) ??
    fail('Aseprite not found: set ASEPRITE_PATH')
  );
};

const verifyExport = (id, folder, clips) => {
  const { frames, tags } = loadInstalled(id, folder);
  const expected = CLIPS.flatMap(clip =>
    clips[clip].map((frame, i) => [`${clip}-${i}`, frame])
  );
  const isRight =
    frames.length === expected.length &&
    expected.every(([name, frame], i) => {
      const { name: exportedName, duration } = frames[i];
      return (
        name === exportedName && duration === DURATION && isSamePicture(frame, frames[i])
      );
    });
  if (!isRight || String(tags.map(({ name }) => name)) !== String(CLIPS)) {
    fail('The exported files are not what was rendered');
  }
};

const exportSprite = (id, ...options) => {
  const toIndex = options.indexOf('--to');
  const folder = toIndex < 0 ? installedDir : path.resolve(options[toIndex + 1]);
  const out = path.join(folder, id);
  const existing = ['aseprite', 'png', 'json'].filter(type =>
    fs.existsSync(`${out}.${type}`)
  );
  if (existing.length && !options.includes('--force')) {
    fail(
      `${out}.{${existing}} already exist and may have been retouched by hand: --force replaces them`
    );
  }

  const clips = Object.fromEntries(CLIPS.map(clip => [clip, loadFrames(id, clip)]));
  const framesFile = path.join(os.tmpdir(), `card-sprites-${id}-${process.pid}.txt`);
  fs.writeFileSync(
    framesFile,
    CLIPS.flatMap(clip => [`T ${clip} ${clips[clip].length}`, ...clips[clip]]).join('\n')
  );
  const params = {
    frames: framesFile,
    palette: Object.entries(PALETTE)
      .map(([letter, hex]) => `${letter}=${hex}`)
      .join(','),
    size: WIDTH,
    out: out.replaceAll('\\', '/')
  };
  const { status, stdout, stderr } = spawnSync(
    findAseprite(),
    [
      '-b',
      ...Object.entries(params).flatMap(([key, value]) => [
        '--script-param',
        `${key}=${value}`
      ]),
      '--script',
      path.join(here, 'lib/export.lua')
    ],
    { encoding: 'utf8' }
  );
  fs.rmSync(framesFile);
  if (status !== 0) fail(`Aseprite failed: ${stderr || stdout}`);
  verifyExport(id, folder, clips);
  console.log(`OK ${out}.{aseprite,png,json}`);
};

const COMMANDS = {
  render,
  'render-clip': renderClip,
  zoom,
  lineup,
  check,
  export: exportSprite
};
const [command, ...args] = process.argv.slice(2);
if (!COMMANDS[command] || !args.length) {
  console.log(HELP);
  process.exit(command && command !== '--help' ? 1 : 0);
}
await COMMANDS[command](...args);
