import type { Ground, GroundPalette, GroundProp } from './looks';

type Grid = {
  width: number;
  height: number;
  set: (x: number, y: number, color: string) => void;
};

const hash = (x: number, y: number, seed: number) => {
  let h =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const smooth = (t: number) => t * t * (3 - 2 * t);
const noise = (x: number, y: number, seed: number) => {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const top = hash(x0, y0, seed) * (1 - tx) + hash(x0 + 1, y0, seed) * tx;
  const bottom =
    hash(x0, y0 + 1, seed) * (1 - tx) + hash(x0 + 1, y0 + 1, seed) * tx;
  return top * (1 - ty) + bottom * ty;
};
const clouds = (x: number, y: number, seed: number) =>
  noise(x, y, seed) * 0.55 +
  noise(x * 2.1, y * 2.1, seed + 1) * 0.3 +
  noise(x * 4.3, y * 4.3, seed + 2) * 0.15;

/** Pixel art goes from a tone to the next with a pattern, never with a blur. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x: number, y: number) =>
  BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5;

const pick = <T>(items: T[], at: number) =>
  items[Math.max(0, Math.min(items.length - 1, Math.floor(at * items.length)))];

const paintWild = (grid: Grid, { tones }: GroundPalette, seed: number) => {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const base = clouds(x / 34, y / 34, seed);
      // the noise stays around its middle: spread it over all the tones
      const spread = (base - 0.5) * 1.9 + 0.5;
      const grain = (hash(x, y, seed + 9) - 0.5) * 0.1;
      grid.set(x, y, pick(tones, spread + dither(x, y) * 0.13 + grain));
    }
  }
};

const paintSlabs = (
  grid: Grid,
  { tones, gap, light, accents }: GroundPalette,
  seed: number
) => {
  const rowHeight = 26;
  for (let row = 0; row * rowHeight < grid.height; row++) {
    let left = -Math.floor(hash(row, 0, seed) * 24);
    for (let slab = 0; left < grid.width; slab++) {
      const width = 24 + Math.floor(hash(row, slab, seed + 1) * 26);
      const tone = hash(row, slab, seed + 2);
      const isWorn = hash(row, slab, seed + 3) > 0.78;
      const lean = (hash(row, slab, seed + 10) - 0.5) * 3;
      for (let y = 0; y < rowHeight; y++) {
        for (let x = 0; x < width; x++) {
          const isGap = y === rowHeight - 1 || x === width - 1;
          const isCorner =
            (x === 0 || x === width - 2) && (y === 0 || y === rowHeight - 2);
          const px = left + x;
          const py = row * rowHeight + y;
          const moss = clouds(px / 26, py / 26, seed + 5);
          let color = pick(tones, tone + (hash(px, py, seed + 4) - 0.5) * 0.14);
          if (isGap || isCorner) {
            color = moss > 0.56 && hash(px, py, seed) > 0.35 ? accents[2] : gap;
            if (moss > 0.62 && hash(px, py, seed) > 0.7) color = accents[0];
          } else if (y === 0 || (x === 0 && y < rowHeight - 3)) {
            color =
              moss > 0.6 && hash(px, py, seed + 6) > 0.6 ? accents[0] : light;
            if (hash(px, py, seed + 7) > 0.82) color = tones[tones.length - 1];
          } else if (y === rowHeight - 2) {
            color = tones[0];
          } else if (
            isWorn &&
            Math.abs(
              x -
                width / 2 -
                (y - rowHeight / 2) * lean -
                (noise(py / 4, row + slab, seed + 11) - 0.5) * 12
            ) < 0.8
          ) {
            color = gap;
          }
          grid.set(px, py, color);
        }
      }
      left += width;
    }
  }
};

const paintPlanks = (
  grid: Grid,
  { tones, gap, light }: GroundPalette,
  seed: number
) => {
  const rowHeight = 13;
  for (let row = 0; row * rowHeight < grid.height; row++) {
    let left = -Math.floor(hash(row, 1, seed) * 70);
    for (let plank = 0; left < grid.width; plank++) {
      const width = 60 + Math.floor(hash(row, plank, seed + 1) * 60);
      const tone = hash(row, plank, seed + 2);
      for (let y = 0; y < rowHeight; y++) {
        for (let x = 0; x < width; x++) {
          const px = left + x;
          const py = row * rowHeight + y;
          // the grain runs along the plank
          const grain = noise(px / 18, py * 0.9 + row * 31, seed + 3);
          let color = pick(tones, tone * 0.6 + grain * 0.5);
          if (y === rowHeight - 1 || x === width - 1) color = gap;
          else if (y === 0) color = grain > 0.35 ? light : tones[3];
          else if (y === rowHeight - 2) color = tones[0];
          else if ((x === 2 || x === width - 4) && y === rowHeight >> 1) {
            color = gap;
          }
          grid.set(px, py, color);
        }
      }
      left += width;
    }
  }
};

/** Square tiles, and some of them have a diamond inlaid. */
const paintTiles = (
  grid: Grid,
  { tones, gap, light, accents }: GroundPalette,
  seed: number
) => {
  const SIZE = 28;
  const half = SIZE / 2 - 1;
  for (let py = 0; py < grid.height; py++) {
    for (let px = 0; px < grid.width; px++) {
      const column = Math.floor(px / SIZE);
      const row = Math.floor(py / SIZE);
      const x = px % SIZE;
      const y = py % SIZE;
      const tone =
        hash(column, row, seed) * 0.6 +
        clouds(px / 40, py / 40, seed + 4) * 0.4;
      let color = pick(tones, tone + (hash(px, py, seed + 1) - 0.5) * 0.12);
      const reach = Math.abs(x - half) + Math.abs(y - half);
      if ((column + row) % 2 === 0) {
        const isFaded = clouds(px / 16, py / 16, seed + 6) > 0.6;
        if (reach === 9) color = isFaded ? tones[0] : accents[1];
        else if (reach < 9 && reach > 5 && !isFaded) color = accents[2];
        else if (reach <= 2) color = isFaded ? tones[0] : accents[0];
      }
      if (x === SIZE - 1 || y === SIZE - 1) color = gap;
      else if (x === 0 || y === 0) {
        color = hash(px, py, seed + 7) > 0.25 ? light : tones[3];
      } else if (x === SIZE - 2 || y === SIZE - 2) color = tones[0];
      grid.set(px, py, color);
    }
  }
};

/** Small things on the ground, as rows of characters: a number is an accent, `#` a shadow, `=` the light. */
const PROPS: Record<GroundProp, string[][]> = {
  tufts: [
    ['.1..', '01.1', '0010', '.##.'],
    ['1.0', '010', '.#.'],
    ['.1.', '101', '.1.', '.0.']
  ],
  blades: [
    ['..2..', '..2..', '.222.', '..0..', '..2..', '..2..', '..2..', '.###.'],
    ['...2', '2.2.', '.2..', '2.2.', '..##'],
    ['0.', '10', '01', '##']
  ],
  crystals: [
    ['..2..', '..0..', '1.00.', '10001', '10.01', '.###.'],
    ['.2.', '.0.', '100', '101', '###'],
    ['2', '1', '#']
  ]
};

const scatter = (
  grid: Grid,
  { palette, prop, density }: Ground,
  seed: number
) => {
  const count = Math.round((grid.width * grid.height * density) / 520);
  for (let i = 0; i < count; i++) {
    const shape = pick(PROPS[prop], hash(i, 1, seed + 20) ** 0.6);
    const left = Math.floor(hash(i, 2, seed + 20) * grid.width);
    const top = Math.floor(hash(i, 3, seed + 20) * grid.height);
    shape.forEach((row, y) =>
      [...row].forEach((cell, x) => {
        if (cell === '.') return;
        const color =
          cell === '#'
            ? palette.gap
            : cell === '='
              ? palette.light
              : palette.accents[Number(cell) % palette.accents.length];
        grid.set(left + x, top + y, color);
      })
    );
  }
};

const PAINTERS = {
  wild: paintWild,
  slabs: paintSlabs,
  planks: paintPlanks,
  tiles: paintTiles
};

/** Paints a ground, seen from above, over the whole canvas. */
export const paintGround = (
  canvas: HTMLCanvasElement,
  ground: Ground,
  seed: number
) => {
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  if (!context || !width || !height) return;
  const image = context.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const colors = new Map<string, number>();
  const toPixel = (color: string) => {
    let value = colors.get(color);
    if (value === undefined) {
      const rgb = parseInt(color.slice(1), 16);
      const [r, g, b] = [rgb >> 16, (rgb >> 8) & 255, rgb & 255];
      value = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      colors.set(color, value);
    }
    return value;
  };
  const grid: Grid = {
    width,
    height,
    set(x, y, color) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      pixels[y * width + x] = toPixel(color);
    }
  };
  PAINTERS[ground.pattern](grid, ground.palette, seed);
  scatter(grid, ground, seed);
  context.putImageData(image, 0, 0);
};
