import { createDrift } from '../../lib/water.mjs';
import { createPuppet } from '../../lib/puppet.mjs';
import { HEIGHT, WIDTH } from '../../lib/renderer.mjs';
import {
  createWater,
  READY_SHADE,
  READY_STREAM,
  along,
  immerse,
  stream
} from './stream.mjs';

/** the ready pose, drawn by hand: the reference for the whole character. The model is built to match it */
const DRAWING = [
  '....................ga............................',
  '...................aWg...aaaa.....................',
  '..................abbba..abbbg....................',
  '...................aaa....aabb....................',
  '............................ab....................',
  '...........................aag....................',
  '..........................agWg....................',
  '........................aagba.....................',
  '..............aWWaabbbbbbaa.......................',
  '............aabgaggbbbgaaa.#a.....................',
  '..........aabaggabbaaa....#U#a....................',
  '.........ababbabbaa........#C#....................',
  '........abbabbbaa..........#C#....................',
  '........abeabba....###..###UU#....................',
  '.......aabebaa....#xxx##UCCUU#....................',
  '......abbedca...####xyxx#UUCU#....................',
  '......abebcba..##xxxxxyxx##IC#....................',
  '......beeabbba#x###xyxyyxy#UC#....................',
  '......bababfeb.#xxyxxxsstz#IC#....................',
  '.....gbbgddfeb.#xxxyyzzztr#CCC#.#.................',
  '...a.gebgfdfba..#xxzyyWezrhUCU##I#................',
  '..abagebcfdga.##xyzzzyssthCUUUiIIU#...............',
  '.aba.abadfba..#xyyzz#zttrCCUUCiiiI#...............',
  'aba.ababdfba..#y####hCCCwwUUi#iiII#...............',
  'aba.abbeffda..t#bd#hCUUUwviiiipUUUU#..............',
  'gba.abbefdcbaaabff#hCCUUUviUUiIICII##...c.........',
  'gbagbbbcdccddbeeff#CCUiiiiIUIUIIsCUIi#ccdc........',
  '.abbbaagcfffffdfff###iUCCCCCUI###is#qdddddaabb....',
  '.aabagaaeeefffeccc...##ChhCCUIUi###qffdbbbbabg....',
  '.ababgaeebbeeeadc......##hhCCUIIii##ffffebabbWaa..',
  '.ababbbeebdfcccc.......#hhUwwUUCUUII#fffebabbgbba.',
  '..abdcbeeebddd........#hCCCUwvIUCUUI#dffeebcccbeba',
  '..abddbbedccdc........#CCUCCUvIIUUUI#dddddbdcdbeba',
  '...addabbddgc.......a.#CUUUUU##vUCII#cccccdabdbeba',
  '....acdcccda.......aba#CUUCCU##vvwww#.....cbedbbba',
  '......cddca.......agba.#CUUCU##vvIw#.......abfaaaa',
  '.......aaa........aWgb.#hCUCCU#vIUI#.......aefabba',
  '...................agb..##UUCU##iIU#........aeaba.',
  '....................aa....##CUUiiIU#.........aaba.',
  '......................a.....#CU#iII#.........aba..',
  '.....................aba.....#CCUiI#.........aea..',
  '....................aba..a....UCC##..........aa...',
  '....................abaaaba...#UU#..........ag....',
  '...................abbbbaa...#i#U#.........cbg....',
  '...................aeeaa....#Uii#.........cddg....',
  '..................abee......#Uiii#.......cddc.....',
  '..................abbb.....#UUiI#.....cacbdc......',
  '....................a.aa...#UI##...cddcbbac.......',
  '.....................abba...#I#ccccddfcaa.........',
  '......................bba..#Uidddbdfcea...........',
  '......................abb##UUiffeeea.a............',
  '.......................ab#UUIiffeebba.............',
  '........................##UUI#aaaaaa..............',
  '.......................#UUUI#.....................',
  '........................#UI#......................',
  '.......................#II#.......................',
  '.......................#I#........................',
  '.......................#II#.......................',
  '........................##........................'
];

/**
 * the part each pixel belongs to
 * L legs, T torso, H head, A raised arm, B lowered arm, w the stream
 */
const PARTS = [
  '....................ww............................',
  '...................www...wwww.....................',
  '..................wwwww..wwwww....................',
  '...................www....wwww....................',
  '............................ww....................',
  '...........................www....................',
  '..........................wwww....................',
  '........................wwwww.....................',
  '..............wwwwwwwwwwwww.......................',
  '............wwwwwwwwwwwwww.Aw.....................',
  '..........wwwwwwwwwwww....AAAw....................',
  '.........wwwwwwwwww........AAA....................',
  '........wwwwwwwww..........AAA....................',
  '........wwwwwww....HHH..AAAAAA....................',
  '.......wwwwwww....HHHHHHAAAAAA....................',
  '......wwwwwww...HHHHHHHHHAAAAA....................',
  '......wwwwwww..HHHHHHHHHHHHAAA....................',
  '......wwwwwwwwHHHHHHHHHHHHHAAA....................',
  '......wwwwwwww.HHHHHHHHHHHHAAA....................',
  '.....wwwwwwwww.HHHHHHHHHHHHAAAA.B.................',
  '...w.wwwwwwwww..HHHHHHHHHHTTTTTBBB................',
  '..wwwwwwwwwww.HHHHHHHHHHHTTTTTBBBBB...............',
  '.www.wwwwwww..HHHHHHHHHHHTTTTTBBBBB...............',
  'www.wwwwwwww..HHHHHHTTTTTTTTTBBBBBB...............',
  'www.wwwwwwww..HHwwTTTTTTTTTTTTBBBBBB..............',
  'www.wwwwwwwwwwwwwwTTTTTTTTTTTBBBBBBBB...w.........',
  'wwwwwwwwwwwwwwwwwwTTTTTTTTTTTTTBBBBBBBwwww........',
  '.wwwwwwwwwwwwwwwwwTTTTTTTTTTTTTBBBBBBwwwwwwwww....',
  '.wwwwwwwwwwwwwwwww...TTTTTTTTTTTTBBBwwwwwwwwww....',
  '.wwwwwwwwwwwwwwww......TTTTTTTTTTTTTwwwwwwwwwwww..',
  '.wwwwwwwwwwwwwww.......LLLLLLLLLLLLLLwwwwwwwwwwww.',
  '..wwwwwwwwwwww........LLLLLLLLLLLLLLLwwwwwwwwwwwww',
  '..wwwwwwwwwwww........LLLLLLLLLLLLLLLwwwwwwwwwwwww',
  '...wwwwwwwwww.......w.LLLLLLLLLLLLLLLwwwwwwwwwwwww',
  '....wwwwwwww.......wwwLLLLLLLLLLLLLLL.....wwwwwwww',
  '......wwwww.......wwww.LLLLLLLLLLLLL.......wwwwwww',
  '.......www........wwww.LLLLLLLLLLLLL.......wwwwwww',
  '...................www..LLLLLLLLLLLL........wwwww.',
  '....................ww....LLLLLLLLLL.........wwww.',
  '......................w.....LLLLLLLL.........www..',
  '.....................www.....LLLLLLL.........www..',
  '....................www..w....LLLLL..........ww...',
  '....................wwwwwww...LLLL..........ww....',
  '...................wwwwwww...LLLLL.........www....',
  '...................wwwww....LLLLL.........wwww....',
  '..................wwww......LLLLLL.......wwww.....',
  '..................wwww.....LLLLLL.....wwwwww......',
  '....................w.ww...LLLLL...wwwwwwww.......',
  '.....................wwww...LLLwwwwwwwwww.........',
  '......................www..LLLwwwwwwwww...........',
  '......................wwwLLLLLwwwwww.w............',
  '.......................wwLLLLLwwwwwww.............',
  '........................LLLLLLwwwwww..............',
  '.......................LLLLLL.....................',
  '........................LLLL......................',
  '.......................LLLL.......................',
  '.......................LLL........................',
  '.......................LLLL.......................',
  '........................LL........................'
];

const [LEFT, TOP] = [35, 57];
// where his outline is left open in the drawing: [part, x, y]
const OPENINGS = [
  ['H', 48, 81],
  ['H', 49, 82],
  ['B', 72, 84],
  ['B', 71, 85],
  ['L', 64, 98],
  ['L', 65, 106],
  ['L', 65, 107],
  ['L', 65, 108]
];

const keyOf = (x, y) => y * WIDTH + x;
const pick = isKept =>
  DRAWING.map((row, j) =>
    row.replace(/./g, (letter, i) => (isKept(PARTS[j][i]) ? letter : '.'))
  );
/** where the two loose drops are: over his head, and beside his knee */
const DROPS = [
  { left: 53, top: 57, right: 57, bottom: 60 },
  { left: 54, top: 90, right: 58, bottom: 95 }
];
const isIn = ({ left, top, right, bottom }, x, y) =>
  x >= left && x <= right && y >= top && y <= bottom;

const puppet = createPuppet({
  ...{
    drawing: pick(part => part !== 'w'),
    map: PARTS,
    order: 'LTBAH'.split('')
  },
  ...{ left: LEFT, top: TOP }
});
/** his body alone, with some parts moved by whole pixels */
const readyBody = shifts => {
  const pixels = [...puppet(shifts)];
  for (const [part, x, y] of OPENINGS) {
    const shift = shifts[part] ?? [0, 0];
    const [dx, dy] = typeof shift === 'function' ? shift(x, y) : shift;
    const k = keyOf(x + dx, y + dy);
    if (pixels[k] === '#') pixels[k] = '.';
  }
  return pixels.join('');
};

const drawnWater = new Array(WIDTH * HEIGHT).fill('.');
const drawnDrops = DROPS.map(() => []);
pick(part => part === 'w').forEach((row, j) =>
  [...row].forEach((letter, i) => {
    if (letter === '.') return;
    const [x, y] = [LEFT + i, TOP + j];
    const n = DROPS.findIndex(area => isIn(area, x, y));
    if (n < 0) drawnWater[keyOf(x, y)] = letter;
    else drawnDrops[n].push({ x, y, letter });
  })
);

// what goes on behind his body, for when he moves
const behind = createWater();
stream(behind, READY_STREAM, { shade: along(READY_SHADE), seed: 3, glints: 0 });
const body = readyBody({});
const covered = behind.back.map((letter, k) => (body[k] === '.' ? '.' : letter));
const drift = createDrift({
  ...{ drawing: drawnWater, points: READY_STREAM, covered, seed: 1 }
});

/**
 * the ready frame, moving: with nothing to move, it is the drawing
 * - shifts: see createPuppet. flow: how far the stream is in its loop, 0 to 1, and how it does it, see createDrift
 * - drops: how many pixels up each loose drop is. extra: more water, drawn by a function
 */
export const ready = ({
  shifts = {},
  flow = 0,
  water = {},
  drops = [0, 0],
  extra
} = {}) => {
  const layers = createWater();
  layers.back = drift(flow, water);
  drawnDrops.forEach((pixels, n) => {
    for (const { x, y, letter } of pixels) layers.back[keyOf(x, y - drops[n])] = letter;
  });
  extra?.(layers);
  return immerse(readyBody(shifts), layers);
};
