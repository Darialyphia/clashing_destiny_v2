import { isDefined } from '@game/shared';
import { assets, type SpriteData } from '@/assets';
import type { FoilLayout, Rect } from './foilLayouts';
import { BACK_SHADER, FRONT_SHADER, VERTEX_SHADER } from './foilShaders';
import { FoilSprites } from './foilSprites';

/** What is needed to draw both plates of a card. Distances are in art pixels. */
export type FoilDrawing = {
  back: { canvas: HTMLCanvasElement; rect: Rect };
  front: { canvas: HTMLCanvasElement; rect: Rect };
  layout: FoilLayout;
  /** assets of the card frame, and of the one where its lines are golden */
  frame: string;
  goldFrame: string;
  /** whether the argyle behind the sprite is cut in crystal, or stays as it is painted */
  hasDiamonds: boolean;
  /** whether lightning turns around the sprite */
  hasLightning: boolean;
  /** how far from the sprite it turns, in art pixels */
  lightningDistance: number;
  /** for how long it has been turning, in seconds at its normal speed */
  lightningSpin: number;
  /** whether the sprite burns */
  hasFlames: boolean;
  /** whether a black hole opens behind the sprite */
  hasSingularity: boolean;
  /** how far its disk has turned, in seconds at its resting speed */
  singularitySpin: number;
  /** pixels drawn per art pixel */
  scale: number;
  sprite: SpriteData;
  spriteFrame: number;
  spriteRect: Rect;
  /** how far the sprite moved from there, the front plate being moved along with it */
  spriteShift: { x: number; y: number };
  /** what must stay readable, at most MAX_KEEP_CLEAR of them */
  keepClear: Rect[];
  time: number;
  /** the player asked for less motion: the foil is frozen, nothing happens on its own */
  isStill: boolean;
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

type Atlas = { tiles: Tile[]; height: number };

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
// over this height, the rest goes in another atlas
const MAX_ATLAS_HEIGHT = 2048;
const MAX_KEEP_CLEAR = 4;

const toVector = ({ x, y, w, h }: Rect) => [x, y, w, h];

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
  private frames = new Map<
    string,
    { texture: WebGLTexture; isReady: boolean }
  >();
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
    this.frames.clear();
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

  /** The texture of a card frame, null while it loads. */
  private getFrame(name: string) {
    const existing = this.frames.get(name);
    if (existing) return existing.isReady ? existing.texture : null;

    const { gl } = this;
    const frame = { texture: gl.createTexture()!, isReady: false };
    this.frames.set(name, frame);
    const image = new Image();
    image.src = assets[name].path;
    image
      .decode()
      .then(() => {
        gl.bindTexture(gl.TEXTURE_2D, frame.texture);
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
        frame.isReady = true;
      })
      .catch(() => {
        // the cards keep their plain look without it
      });
    return null;
  }

  /** Whether everything needed to draw this card is loaded. What is missing starts loading. */
  canDraw({
    sprite,
    spriteFrame,
    frame,
    goldFrame
  }: Pick<FoilDrawing, 'sprite' | 'spriteFrame' | 'frame' | 'goldFrame'>) {
    if (this.isLost) return false;
    const loaded = [
      this.getFrame(frame),
      this.getFrame(goldFrame),
      this.sprites.get(sprite, spriteFrame)
    ];
    return loaded.every(isDefined);
  }

  draw(drawings: FoilDrawing[]) {
    if (this.isLost) return;
    this.pack(drawings).forEach(atlas => this.drawAtlas(atlas));
  }

  private drawAtlas({ tiles, height }: Atlas) {
    const { gl } = this;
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
        gl.uniform1i(program.uniforms.uGoldFrame, 2);
      }
      tiles
        .filter(tile => tile.isFront === isFront)
        .forEach(tile => this.drawTile(tile, program));
    }

    this.copyTiles(tiles);
  }

  /** Lays the plates out in rows, in as many atlases as needed. */
  private pack(drawings: FoilDrawing[]) {
    const tiles: Tile[] = drawings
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

    const atlases: Atlas[] = [];
    let x = 0;
    let y = 0;
    // the tiles go from the highest to the lowest: the first one of a row sets its height
    let rowHeight = 0;
    for (const tile of tiles) {
      let atlas = atlases.at(-1);
      if (!atlas || x + tile.w > ATLAS_WIDTH) {
        x = 0;
        y += rowHeight;
        rowHeight = tile.h;
        if (!atlas || y + tile.h > MAX_ATLAS_HEIGHT) {
          y = 0;
          atlas = { tiles: [], height: 0 };
          atlases.push(atlas);
        }
      }
      tile.x = x;
      tile.y = y;
      x += tile.w;
      atlas.tiles.push(tile);
      atlas.height = Math.max(atlas.height, y + tile.h);
    }
    return atlases;
  }

  private drawTile(tile: Tile, { uniforms }: Program) {
    const { gl } = this;
    const { drawing, plate } = tile;
    const sprite = this.sprites.get(drawing.sprite, drawing.spriteFrame);
    if (!sprite) return;

    // WebGL counts from the bottom
    const bottom = this.surface.height - tile.y - tile.h;
    gl.viewport(tile.x, bottom, tile.w, tile.h);
    if (!tile.isFront) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.getFrame(drawing.frame));
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.getFrame(drawing.goldFrame));
    }
    gl.activeTexture(gl.TEXTURE0);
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
    const {
      size,
      heart,
      lattice,
      banner,
      text,
      brilliance,
      strikePeriod,
      reach
    } = drawing.layout;
    gl.uniform2f(uniforms.uCard, size.w, size.h);
    gl.uniform2f(uniforms.uHeart, heart.x, heart.y);
    gl.uniform1f(uniforms.uBrilliance, brilliance);
    gl.uniform1f(uniforms.uLightning, drawing.hasLightning ? 1 : 0);
    gl.uniform1f(uniforms.uReach, reach);
    gl.uniform1f(uniforms.uDistance, drawing.lightningDistance);
    gl.uniform1f(uniforms.uStrikePeriod, strikePeriod);
    gl.uniform1f(uniforms.uSpin, drawing.lightningSpin);
    gl.uniform1f(uniforms.uSingularity, drawing.hasSingularity ? 1 : 0);
    gl.uniform1f(uniforms.uSwirl, drawing.singularitySpin);
    gl.uniform1f(uniforms.uMotion, drawing.isStill ? 0 : 1);
    const { x, y, w, h } = drawing.spriteRect;
    // the front plate is already moved along with the sprite
    const shift = tile.isFront ? { x: 0, y: 0 } : drawing.spriteShift;
    gl.uniform4f(
      uniforms.uBody,
      x + shift.x + sprite.body.x * w,
      y + shift.y + sprite.body.y * h,
      sprite.body.halfWidth * w,
      sprite.body.halfHeight * h
    );
    gl.uniform4f(uniforms.uSpriteRect, x + shift.x, y + shift.y, w, h);
    if (tile.isFront) {
      const keepClear = new Float32Array(MAX_KEEP_CLEAR * 4);
      drawing.keepClear
        .slice(0, MAX_KEEP_CLEAR)
        .forEach((rect, i) => keepClear.set(toVector(rect), i * 4));
      gl.uniform4fv(uniforms['uKeepClear[0]'], keepClear);
    } else {
      gl.uniform2f(uniforms.uLattice, lattice.x, lattice.y);
      gl.uniform4f(
        uniforms.uBanner,
        banner.left,
        banner.right,
        banner.top,
        banner.shoulder
      );
      gl.uniform1f(uniforms.uFlames, drawing.hasFlames ? 1 : 0);
      gl.uniform1f(uniforms.uDiamonds, drawing.hasDiamonds ? 1 : 0);
      gl.uniform4fv(uniforms.uText, text ? toVector(text) : [0, 0, -1, -1]);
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
