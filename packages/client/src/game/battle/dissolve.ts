/**
 * How a card of the board burns away: a sheet of frames where more and more pixels are gone.
 * One is used as a mask, the other has the embers along the edge of what is left.
 */
export const DISSOLVE_FRAMES = 12;
/** In pixels of the card: more than the card, since the art comes out of it. */
export const DISSOLVE_MARGIN = { x: 12, top: 40, bottom: 6 };
const WIDTH = 97 + DISSOLVE_MARGIN.x * 2;
const HEIGHT = 81 + DISSOLVE_MARGIN.top + DISSOLVE_MARGIN.bottom;
const EMBERS = [
  [255, 246, 200],
  [255, 179, 71],
  [214, 60, 40]
];

const random = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
/** patches of a few pixels, with ragged edges */
const patches = (x: number, y: number) => {
  const cell = (size: number) =>
    random(Math.floor(x / size), Math.floor(y / size) + size);
  return cell(12) * 0.4 + cell(5) * 0.35 + cell(2) * 0.25;
};

let sheets: { mask: string; embers: string } | null = null;
export const makeDissolve = () => {
  if (sheets) return sheets;
  const paint = (
    colorAt: (left: number) => number[] | null | undefined
  ): string => {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * DISSOLVE_FRAMES;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    const image = context.createImageData(canvas.width, HEIGHT);
    for (let frame = 0; frame < DISSOLVE_FRAMES; frame++) {
      const progress = (frame / (DISSOLVE_FRAMES - 1)) * 1.02;
      for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
          // from the bottom up
          const goesAt = patches(x, y) * 0.62 + (1 - y / HEIGHT) * 0.38;
          const color = colorAt(goesAt - progress);
          if (!color) continue;
          const at = (y * canvas.width + frame * WIDTH + x) * 4;
          image.data.set([...color, 255], at);
        }
      }
    }
    context.putImageData(image, 0, 0);
    return `url(${canvas.toDataURL()})`;
  };
  sheets = {
    mask: paint(left => (left > 0 ? [0, 0, 0] : null)),
    embers: paint(left =>
      left > 0 && left < 0.12 ? EMBERS[Math.floor(left / 0.04)] : null
    )
  };
  return sheets;
};
