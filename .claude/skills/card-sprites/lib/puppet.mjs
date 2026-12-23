import { HEIGHT, WIDTH } from './renderer.mjs';

/**
 * Animates a finished drawing by moving its parts by whole pixels: every pixel stays one the artist chose
 * - drawing: rows of palette letters
 * - map: rows of the same size, the letter of the part each pixel belongs to
 * - order: the letters of the parts, from the furthest to the nearest
 * - left, top: where the drawing is on the canvas
 */

const NEIGHBOURS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0]
];
// how far a part goes on behind the ones in front of it, for when they move away
const HIDDEN_DEPTH = 3;

const keyOf = (x, y) => y * WIDTH + x;
const isInside = (x, y) => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;

/** the black outline is never moved, it is drawn again around the result */
export const outline = pixels => {
  const result = pixels.slice();
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (pixels[keyOf(x, y)] !== '.') continue;
      const isEdge = NEIGHBOURS.some(([dx, dy]) => {
        const isFilled =
          isInside(x + dx, y + dy) && !'.#'.includes(pixels[keyOf(x + dx, y + dy)]);
        return isFilled;
      });
      if (isEdge) result[keyOf(x, y)] = '#';
    }
  }
  return result;
};

export const createPuppet = ({ drawing, map, order, left, top }) => {
  const colors = new Array(WIDTH * HEIGHT).fill('.');
  drawing.forEach((row, j) =>
    [...row].forEach((letter, i) => {
      if (letter !== '#') colors[keyOf(left + i, top + j)] = letter;
    })
  );
  // black pixels the outline doesn't explain are details of the drawing
  const outlined = outline(colors);
  const partOf = new Map();
  drawing.forEach((row, j) =>
    [...row].forEach((letter, i) => {
      const k = keyOf(left + i, top + j);
      if (letter === '#' && outlined[k] !== '#') colors[k] = '#';
      if (colors[k] !== '.') partOf.set(k, map[j][i]);
    })
  );

  const layers = order.map((part, depth) => {
    const pixels = new Map();
    for (const [k, owner] of partOf) if (owner === part) pixels.set(k, colors[k]);
    if (!pixels.size) throw new Error(`The part ${part} is not on the map`);
    for (let step = 0; step < HIDDEN_DEPTH; step++) {
      for (const [k, letter] of [...pixels]) {
        if (letter === '#') continue;
        const x = k % WIDTH;
        const y = Math.floor(k / WIDTH);
        for (const [dx, dy] of NEIGHBOURS) {
          const q = keyOf(x + dx, y + dy);
          const isCovered = order.indexOf(partOf.get(q)) > depth;
          if (isCovered && !pixels.has(q)) pixels.set(q, letter);
        }
      }
    }
    return { part, pixels: [...pixels] };
  });

  /**
   * a frame, as a string of palette letters
   * - shifts: { [part]: [dx, dy] or (x, y) => [dx, dy] }, in whole pixels
   * - stamps: [{ rows, x, y }], drawn over it
   */
  return (shifts = {}, stamps = []) => {
    const pixels = new Array(WIDTH * HEIGHT).fill('.');
    for (const { part, pixels: own } of layers) {
      const shift = shifts[part] ?? [0, 0];
      for (const [k, letter] of own) {
        const [x, y] = [k % WIDTH, Math.floor(k / WIDTH)];
        const [dx, dy] = typeof shift === 'function' ? shift(x, y) : shift;
        if (isInside(x + dx, y + dy)) pixels[keyOf(x + dx, y + dy)] = letter;
      }
    }
    for (const { rows, x, y } of stamps) {
      rows.forEach((row, j) =>
        [...row].forEach((letter, i) => {
          if (letter !== '.') pixels[keyOf(x + i, y + j)] = letter;
        })
      );
    }
    return outline(pixels).join('');
  };
};
