import { assets, type SpriteData } from '@/assets';

export type Rgb = [number, number, number];
export type Tints = { a: Rgb; b: Rgb };
/** Where the drawing is in the frame of its sprite, as fractions of that frame. */
export type Body = {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
};

type Sheet = {
  image: HTMLImageElement;
  users: number;
  isReady: boolean;
  tints: Tints;
  body: Body;
  frames: Map<number, WebGLTexture>;
  releaseTimeout?: ReturnType<typeof setTimeout>;
};

// violet and cyan, for sprites without any color of their own
const FALLBACK_TINTS: Tints = { a: [0.62, 0.45, 1], b: [0.3, 0.75, 1] };
const FALLBACK_BODY: Body = { x: 0.5, y: 0.5, halfWidth: 0.3, halfHeight: 0.3 };
const HUE_BINS = 12;
// a card that moves on the board is unmounted then mounted again: its sprite is kept in between
const RELEASE_DELAY = 10_000;

/** Same hue, but saturated and bright enough to be used as light. */
const toLight = ([r, g, b]: Rgb): Rgb => {
  const max = Math.max(r, g, b) || 1;
  const min = Math.min(r, g, b);
  const saturation = (max - min) / max;
  const boost = saturation > 0 ? Math.max(1, 0.72 / saturation) : 1;
  return [r, g, b].map(channel =>
    Math.max(0, 1 - ((max - channel) / max) * boost)
  ) as Rgb;
};

/** The two main colors of a sprite: the foil is tinted with them. */
export const extractTints = (pixels: Uint8ClampedArray): Tints => {
  const bins = Array.from({ length: HUE_BINS }, () => ({
    weight: 0,
    color: [0, 0, 0] as Rgb
  }));

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [r, g, b] = [
      pixels[i] / 255,
      pixels[i + 1] / 255,
      pixels[i + 2] / 255
    ];
    const max = Math.max(r, g, b);
    const chroma = max - Math.min(r, g, b);
    if (chroma < 0.12) continue;

    const sextant =
      max === r
        ? ((g - b) / chroma + 6) % 6
        : max === g
          ? (b - r) / chroma + 2
          : (r - g) / chroma + 4;
    const bin = bins[Math.floor((sextant / 6) * HUE_BINS) % HUE_BINS];
    // vivid pixels matter more than how many there are
    const weight = chroma * chroma;
    bin.weight += weight;
    bin.color[0] += r * weight;
    bin.color[1] += g * weight;
    bin.color[2] += b * weight;
  }

  const ranked = bins
    .map((bin, index) => ({ ...bin, index }))
    .filter(bin => bin.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  const main = ranked[0];
  if (!main) return FALLBACK_TINTS;

  const isFarFromMain = (index: number) => {
    const distance = Math.abs(index - main.index);
    return Math.min(distance, HUE_BINS - distance) >= 2;
  };
  const second = ranked.find(
    bin => isFarFromMain(bin.index) && bin.weight > main.weight * 0.06
  );

  const a = toLight(main.color);
  return {
    a,
    // a sprite of a single color gets a shade of violet as its second one
    b: second
      ? toLight(second.color)
      : toLight([a[0] * 0.5 + 0.25, a[1] * 0.35, a[2] * 0.5 + 0.5])
  };
};

/** Its center of mass and how much it spreads around it: a raised weapon does not count as much as the body. */
export const findBody = (
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): Body => {
  let count = 0;
  const sum = { x: 0, y: 0, xx: 0, yy: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < 128) continue;
      count++;
      sum.x += x;
      sum.y += y;
      sum.xx += x * x;
      sum.yy += y * y;
    }
  }
  if (count === 0) return FALLBACK_BODY;

  const center = { x: sum.x / count, y: sum.y / count };
  // the half size of the box that would be spread as much
  const toHalfSize = (squares: number, mean: number) =>
    Math.sqrt(3 * Math.max(squares / count - mean * mean, 0));
  return {
    x: (center.x + 0.5) / width,
    y: (center.y + 0.5) / height,
    halfWidth: toHalfSize(sum.xx, center.x) / width,
    halfHeight: toHalfSize(sum.yy, center.y) / height
  };
};

/**
 * The sprites of the foil cards, as one small texture per animation frame:
 * whole sheets are wider than what a GPU accepts.
 */
export class FoilSprites {
  private sheets = new Map<string, Sheet>();
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;

  constructor(private gl: WebGL2RenderingContext) {}

  acquire(sprite: SpriteData) {
    const existing = this.sheets.get(sprite.id);
    if (existing) {
      clearTimeout(existing.releaseTimeout);
      existing.users++;
      return;
    }

    const image = new Image();
    const sheet: Sheet = {
      image,
      users: 1,
      isReady: false,
      tints: FALLBACK_TINTS,
      body: FALLBACK_BODY,
      frames: new Map()
    };
    this.sheets.set(sprite.id, sheet);
    image.src = assets[sprite.id].path;
    image
      .decode()
      .then(() => {
        const { data, width, height } = this.readFrame(sheet, sprite, 0);
        sheet.tints = extractTints(data);
        sheet.body = findBody(data, width, height);
        sheet.isReady = true;
      })
      .catch(() => {
        // the card keeps its plain look without its sprite
      });
  }

  release(sprite: SpriteData) {
    const sheet = this.sheets.get(sprite.id);
    if (!sheet) return;
    sheet.users--;
    if (sheet.users > 0) return;

    sheet.releaseTimeout = setTimeout(() => {
      sheet.frames.forEach(texture => this.gl.deleteTexture(texture));
      this.sheets.delete(sprite.id);
    }, RELEASE_DELAY);
  }

  /** null until the sheet is loaded */
  get(sprite: SpriteData, frame: number) {
    const sheet = this.sheets.get(sprite.id);
    if (!sheet?.isReady) return null;

    let texture = sheet.frames.get(frame);
    if (!texture) {
      texture = this.upload(this.readFrame(sheet, sprite, frame));
      sheet.frames.set(frame, texture);
    }
    return { texture, tints: sheet.tints, body: sheet.body };
  }

  /** The textures died with the WebGL context, they are uploaded again when needed. */
  forgetTextures() {
    this.sheets.forEach(sheet => sheet.frames.clear());
  }

  private readFrame(sheet: Sheet, sprite: SpriteData, frame: number) {
    const { w, h } = sprite.frameSize;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.drawImage(sheet.image, frame * w, 0, w, h, 0, 0, w, h);
    return this.ctx.getImageData(0, 0, w, h);
  }

  private upload(pixels: ImageData) {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    // the mipmaps are how the shader gets a blurred silhouette for free
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }
}
