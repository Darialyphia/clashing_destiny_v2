import { assets, type SpriteData } from '@/assets';
import { BACK_SHADER, FRONT_SHADER, VERTEX_SHADER } from './foilShaders';
import { FoilSprites } from './foilSprites';

/** A rectangle on the card, in art pixels. */
export type Rect = { x: number; y: number; w: number; h: number };

/** What is needed to draw both plates of a card. Distances are in art pixels. */
export type FoilDrawing = {
  back: { canvas: HTMLCanvasElement; rect: Rect };
  front: { canvas: HTMLCanvasElement; rect: Rect };
  /** device pixels per art pixel */
  scale: number;
  sprite: SpriteData;
  spriteFrame: number;
  spriteRect: Rect;
  /** whether there is a stat at the top right, the bottom left and the bottom right */
  stats: [boolean, boolean, boolean];
  time: number;
  seed: number;
  energy: number;
  hover: number;
  /** seconds since the last surge */
  pulse: number;
  light: { x: number; y: number; strength: number };
};

type Program = {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation>;
};

type Tile = {
  drawing: FoilDrawing;
  plate: FoilDrawing['back'];
  isFront: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
};

const ATLAS_WIDTH = 2048;
// the atlas only grows by steps, resizing it is expensive
const ATLAS_HEIGHT_STEP = 256;

const createSurface = () => {
  const options: WebGLContextAttributes = {
    antialias: false,
    depth: false,
    stencil: false,
    // without a real GPU, the foils are not worth the slowdown
    failIfMajorPerformanceCaveat: true
  };
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(1, 1);
    const gl = canvas.getContext('webgl2', options);
    if (gl) return { canvas, gl };
  }
  // some browsers have OffscreenCanvas but no WebGL in it
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', options);
  return gl ? { canvas, gl } : null;
};

/**
 * Draws all the foil cards with a single WebGL context: browsers only allow a few of them.
 * Every plate is drawn in one atlas, then copied in the canvas of its card.
 */
export class FoilRenderer {
  static create() {
    const surface = createSurface();
    if (!surface) return null;
    try {
      return new FoilRenderer(surface.canvas, surface.gl);
    } catch (err) {
      console.error('The foil renderer could not start', err);
      return null;
    }
  }

  readonly sprites: FoilSprites;
  private backProgram!: Program;
  private frontProgram!: Program;
  private frameTexture!: WebGLTexture;
  private isFrameReady = false;
  private isLost = false;
  private contexts = new WeakMap<
    HTMLCanvasElement,
    CanvasRenderingContext2D | null
  >();

  private constructor(
    private surface: OffscreenCanvas | HTMLCanvasElement,
    private gl: WebGL2RenderingContext
  ) {
    this.sprites = new FoilSprites(gl);
    this.setup();

    surface.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.isLost = true;
    });
    surface.addEventListener('webglcontextrestored', () => {
      this.sprites.forgetTextures();
      this.setup();
      this.isLost = false;
    });
  }

  private setup() {
    const { gl } = this;
    this.backProgram = this.createProgram(BACK_SHADER);
    this.frontProgram = this.createProgram(FRONT_SHADER);
    gl.bindVertexArray(gl.createVertexArray());
    gl.disable(gl.BLEND);
    this.loadFrame();
  }

  private createProgram(fragmentSource: string): Program {
    const { gl } = this;
    const program = gl.createProgram()!;
    const sources = [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, fragmentSource]
    ] as const;
    for (const [type, source] of sources) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'invalid foil shader');
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'invalid foil program');
    }

    const uniforms: Program['uniforms'] = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      uniforms[name] = gl.getUniformLocation(program, name)!;
    }
    return { program, uniforms };
  }

  private loadFrame() {
    const { gl } = this;
    this.isFrameReady = false;
    this.frameTexture = gl.createTexture()!;
    const image = new Image();
    image.src = assets['ui/card/v3/card-front-small'].path;
    image
      .decode()
      .then(() => {
        gl.bindTexture(gl.TEXTURE_2D, this.frameTexture);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        this.isFrameReady = true;
      })
      .catch(() => {
        // the cards keep their plain look without it
      });
  }

  /** Whether everything needed to draw this card is loaded. */
  canDraw(sprite: SpriteData, frame: number) {
    return (
      !this.isLost &&
      this.isFrameReady &&
      this.sprites.get(sprite, frame) !== null
    );
  }

  draw(drawings: FoilDrawing[]) {
    if (this.isLost || !this.isFrameReady || drawings.length === 0) return;
    const { gl } = this;

    const { tiles, height } = this.pack(drawings);
    const atlasHeight =
      Math.ceil(height / ATLAS_HEIGHT_STEP) * ATLAS_HEIGHT_STEP;
    if (
      this.surface.width !== ATLAS_WIDTH ||
      this.surface.height < atlasHeight
    ) {
      this.surface.width = ATLAS_WIDTH;
      this.surface.height = atlasHeight;
    }

    for (const isFront of [false, true]) {
      const program = isFront ? this.frontProgram : this.backProgram;
      gl.useProgram(program.program);
      gl.uniform1i(program.uniforms.uSprite, 0);
      if (!isFront) {
        gl.uniform1i(program.uniforms.uFrame, 1);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.frameTexture);
      }
      gl.activeTexture(gl.TEXTURE0);
      tiles
        .filter(tile => tile.isFront === isFront)
        .forEach(tile => this.drawTile(tile, program));
    }

    this.copyTiles(tiles);
  }

  /** Lays the plates out in rows. */
  private pack(drawings: FoilDrawing[]) {
    const tiles = drawings
      .flatMap(drawing =>
        [false, true].map(isFront => {
          const plate = isFront ? drawing.front : drawing.back;
          return {
            drawing,
            plate,
            isFront,
            x: 0,
            y: 0,
            w: Math.min(Math.round(plate.rect.w * drawing.scale), ATLAS_WIDTH),
            h: Math.round(plate.rect.h * drawing.scale)
          };
        })
      )
      .sort((a, b) => b.h - a.h);

    let x = 0;
    let y = 0;
    let rowHeight = 0;
    for (const tile of tiles) {
      if (x + tile.w > ATLAS_WIDTH) {
        x = 0;
        y += rowHeight;
        rowHeight = 0;
      }
      tile.x = x;
      tile.y = y;
      x += tile.w;
      rowHeight = Math.max(rowHeight, tile.h);
    }
    return { tiles, height: y + rowHeight };
  }

  private drawTile(tile: Tile, { uniforms }: Program) {
    const { gl } = this;
    const { drawing, plate } = tile;
    const sprite = this.sprites.get(drawing.sprite, drawing.spriteFrame);
    if (!sprite) return;

    // WebGL counts from the bottom
    const bottom = this.surface.height - tile.y - tile.h;
    gl.viewport(tile.x, bottom, tile.w, tile.h);
    gl.bindTexture(gl.TEXTURE_2D, sprite.texture);

    gl.uniform3f(uniforms.uTile, tile.x, bottom, tile.h);
    gl.uniform1f(uniforms.uScale, drawing.scale);
    gl.uniform2f(uniforms.uOrigin, plate.rect.x, plate.rect.y);
    gl.uniform1f(uniforms.uTime, drawing.time);
    gl.uniform1f(uniforms.uSeed, drawing.seed);
    gl.uniform1f(uniforms.uEnergy, drawing.energy);
    gl.uniform1f(uniforms.uHover, drawing.hover);
    gl.uniform1f(uniforms.uPulse, drawing.pulse);
    gl.uniform3f(
      uniforms.uLight,
      drawing.light.x,
      drawing.light.y,
      drawing.light.strength
    );
    gl.uniform3fv(uniforms.uTintA, sprite.tints.a);
    gl.uniform3fv(uniforms.uTintB, sprite.tints.b);
    const { x, y, w, h } = drawing.spriteRect;
    gl.uniform4f(uniforms.uSpriteRect, x, y, w, h);
    if (tile.isFront) {
      const [topRight, bottomLeft, bottomRight] = drawing.stats;
      gl.uniform3f(
        uniforms.uStats,
        Number(topRight),
        Number(bottomLeft),
        Number(bottomRight)
      );
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private copyTiles(tiles: Tile[]) {
    // a snapshot of the atlas, taken once: copying from the WebGL canvas itself would take one per card
    const atlas =
      'transferToImageBitmap' in this.surface
        ? this.surface.transferToImageBitmap()
        : this.surface;

    for (const { plate, x, y, w, h } of tiles) {
      const { canvas } = plate;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (!this.contexts.has(canvas)) {
        this.contexts.set(canvas, canvas.getContext('2d'));
      }
      const ctx = this.contexts.get(canvas);
      if (!ctx) continue;
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(atlas, x, y, w, h, 0, 0, w, h);
    }

    if ('close' in atlas) atlas.close();
  }
}
