import { assets, sprites } from '@/assets';
import {
  NPC_PLACEMENTS,
  PROPS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type OverworldNpcId,
  type Point,
  type Prop
} from './overworldMap';
import type { Direction } from './overworldMovement';

/** The pixel of every character frame that sits between the character's feet. */
const CHARACTER_ANCHOR: Point = { x: 18, y: 41 };
const CHARACTER_HEIGHT = 30;
const TALK_BUBBLE_OFFSET: Point = { x: 11, y: -44 };

// the camera shows a bit of sky past the edges of the island
const CAMERA_MARGIN = 24;
const MIN_VIEW: Point = { x: 400, y: 225 };
const MIN_SCALE = 2;

const SKY_TOP = [98, 103, 176];
const SKY_BOTTOM = [44, 43, 94];
const SKY_BAND_COUNT = 18;
const SKY_BANDS = Array.from({ length: SKY_BAND_COUNT }, (_, i) => {
  const channels = SKY_TOP.map((top, channel) =>
    Math.round(top + ((SKY_BOTTOM[channel] - top) * i) / (SKY_BAND_COUNT - 1))
  );
  return `rgb(${channels.join(' ')})`;
});
const CLOUDS = [
  { asset: 'cloud-1', x: 20, y: 24, speed: 5, depth: 0.5 },
  { asset: 'cloud-2', x: 330, y: 8, speed: 4, depth: 0.4 },
  { asset: 'cloud-1', x: 520, y: 210, speed: 6, depth: 0.6 },
  { asset: 'cloud-2', x: 120, y: 300, speed: 5, depth: 0.5 },
  { asset: 'cloud-1', x: 300, y: 372, speed: 8, depth: 0.7 },
  { asset: 'cloud-2', x: 600, y: 396, speed: 7, depth: 0.65 }
];
const CLOUD_WRAP_MARGIN = 160;

const PETAL_COLORS = ['#f0b1c8', '#da7cb4', '#fae1d3'];
const PETALS = Array.from({ length: 26 }, (_, i) => ({
  x: 236 + ((i * 67) % 170),
  y: 84 + ((i * 29) % 50),
  fall: 96 + ((i * 41) % 60),
  duration: 5200 + ((i * 733) % 3600),
  delay: (i * 977) % 8000,
  sway: 4 + (i % 4) * 2,
  color: PETAL_COLORS[i % PETAL_COLORS.length]
}));

// a prop the player walks behind lets them show through
const HIDING_PROP_OPACITY = 0.55;
const OPACITY_CHANGE_PER_MS = 1 / 400;

const asset = (name: string) => `overworld/${name}`;

const IMAGES = [
  'ground',
  'player',
  'talk-bubble',
  ...CLOUDS.map(cloud => cloud.asset),
  ...PROPS.map(prop => prop.asset),
  ...NPC_PLACEMENTS.map(npc => `npc-${npc.id}`)
];

const loadImage = async (name: string) => {
  const image = new Image();
  image.src = assets[asset(name)].path;
  try {
    await image.decode();
    return image;
  } catch (err) {
    // the world is still usable with one drawing missing
    console.error(`Could not load the overworld image ${name}`, err);
    return null;
  }
};

export type OverworldFrame = {
  time: number;
  delta: number;
  player: Point & { facing: Direction; isWalking: boolean };
  npcInRange: OverworldNpcId | null;
};

const clampCamera = (target: number, viewSize: number, worldSize: number) => {
  const min = -CAMERA_MARGIN;
  const max = worldSize + CAMERA_MARGIN - viewSize;
  if (max < min) return Math.round((worldSize - viewSize) / 2);
  return Math.round(Math.min(max, Math.max(min, target)));
};

/** How many screen pixels one pixel of the world takes. */
export const getWorldScale = (viewportWidth: number, viewportHeight: number) =>
  Math.max(
    MIN_SCALE,
    Math.floor(
      Math.min(viewportWidth / MIN_VIEW.x, viewportHeight / MIN_VIEW.y)
    )
  );

export const createOverworldRenderer = async (canvas: HTMLCanvasElement) => {
  const names = [...new Set(IMAGES)];
  const loaded = await Promise.all(names.map(loadImage));
  const images = new Map(names.map((name, i) => [name, loaded[i]]));

  const ctx = canvas.getContext('2d')!;
  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );
  const propOpacities = new Map<Prop, number>(
    PROPS.map(prop => [prop, 1] as const)
  );

  /** Draws an image, or the current frame of one of its animations, at its top left corner. */
  const draw = (
    name: string,
    x: number,
    y: number,
    { animation = 'idle', time = 0, flipped = false } = {}
  ) => {
    const image = images.get(name);
    if (!image) return;

    const sprite = sprites[asset(name)];
    const range = sprite?.animations[animation];
    if (!range) {
      ctx.drawImage(image, x, y);
      return;
    }

    const frameCount = range.endFrame - range.startFrame + 1;
    const frame =
      range.startFrame + (Math.floor(time / range.frameDuration) % frameCount);
    const { w, h } = sprite.frameSize;
    ctx.save();
    ctx.translate(flipped ? x + w : x, y);
    if (flipped) ctx.scale(-1, 1);
    ctx.drawImage(image, frame * w, 0, w, h, 0, 0, w, h);
    ctx.restore();
  };

  const drawSky = (camera: Point, time: number) => {
    const bandHeight = Math.ceil(canvas.height / SKY_BANDS.length);
    SKY_BANDS.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, i * bandHeight, canvas.width, bandHeight);
    });

    const wrapWidth = WORLD_WIDTH + CLOUD_WRAP_MARGIN * 2;
    for (const cloud of CLOUDS) {
      const drift = (cloud.x + (time / 1000) * cloud.speed) % wrapWidth;
      draw(
        cloud.asset,
        Math.round(drift - CLOUD_WRAP_MARGIN - camera.x * cloud.depth),
        Math.round(cloud.y - camera.y * cloud.depth)
      );
    }
  };

  const drawPetals = (time: number) => {
    for (const petal of PETALS) {
      const progress = ((time + petal.delay) % petal.duration) / petal.duration;
      ctx.globalAlpha = progress > 0.9 ? (1 - progress) * 10 : 1;
      ctx.fillStyle = petal.color;
      ctx.fillRect(
        Math.round(
          petal.x +
            progress * 26 +
            Math.sin(progress * 12 + petal.delay) * petal.sway
        ),
        Math.round(petal.y + progress * petal.fall),
        2,
        Math.sin(progress * 20 + petal.delay) > 0 ? 2 : 1
      );
    }
    ctx.globalAlpha = 1;
  };

  const isHidingPlayer = (prop: Prop, player: Point) => {
    const image = images.get(prop.asset);
    // bushes and rocks are too low to hide anyone
    if (!image || image.height <= CHARACTER_HEIGHT) return false;
    if (player.y >= prop.y) return false;
    const left = prop.x - prop.anchor.x;
    const top = prop.y - prop.anchor.y;
    return (
      player.x > left &&
      player.x < left + image.width &&
      player.y > top &&
      player.y - CHARACTER_HEIGHT < prop.y
    );
  };

  const drawProp = (prop: Prop, { player, delta, time }: OverworldFrame) => {
    const target = isHidingPlayer(prop, player) ? HIDING_PROP_OPACITY : 1;
    const opacity = propOpacities.get(prop)!;
    const change = delta * OPACITY_CHANGE_PER_MS;
    const next =
      opacity > target
        ? Math.max(target, opacity - change)
        : Math.min(target, opacity + change);
    propOpacities.set(prop, next);

    ctx.globalAlpha = next;
    draw(prop.asset, prop.x - prop.anchor.x, prop.y - prop.anchor.y, { time });
    ctx.globalAlpha = 1;
  };

  const drawShadow = ({ x, y }: Point) => {
    ctx.fillStyle = 'rgb(26 28 51 / 0.35)';
    ctx.fillRect(x - 7, y - 2, 14, 4);
    ctx.fillRect(x - 9, y - 1, 18, 2);
  };

  const drawPlayer = (position: Point, { player, time }: OverworldFrame) => {
    const isSideways = player.facing === 'left' || player.facing === 'right';
    const side = isSideways ? 'side' : player.facing;
    drawShadow(position);
    draw(
      'player',
      position.x - CHARACTER_ANCHOR.x,
      position.y - CHARACTER_ANCHOR.y,
      {
        animation: `${player.isWalking ? 'walk' : 'idle'}-${side}`,
        time,
        flipped: player.facing === 'left'
      }
    );
  };

  return {
    /** Draws the world and returns where its top left corner is on the canvas. */
    render(frame: OverworldFrame): Point {
      const { time } = frame;
      // the scenery stands still with reduced motion, the characters still move
      const sceneryTime = prefersReducedMotion.matches ? 0 : time;
      const player = {
        x: Math.round(frame.player.x),
        y: Math.round(frame.player.y)
      };
      const camera = {
        x: clampCamera(player.x - canvas.width / 2, canvas.width, WORLD_WIDTH),
        y: clampCamera(
          player.y - CHARACTER_HEIGHT / 2 - canvas.height / 2,
          canvas.height,
          WORLD_HEIGHT
        )
      };

      ctx.imageSmoothingEnabled = false;
      drawSky(camera, sceneryTime);

      ctx.save();
      ctx.translate(-camera.x, -camera.y);
      draw('ground', 0, 0);

      // what is lower on the screen is closer, and covers what is behind
      const entities = [
        ...PROPS.map(prop => ({
          y: prop.y,
          draw: () => drawProp(prop, { ...frame, time: sceneryTime })
        })),
        ...NPC_PLACEMENTS.map((npc, i) => ({
          y: npc.y,
          draw: () => {
            drawShadow(npc);
            draw(
              `npc-${npc.id}`,
              npc.x - CHARACTER_ANCHOR.x,
              npc.y - CHARACTER_ANCHOR.y,
              // so that they don't all breathe together
              { time: time + i * 310 }
            );
          }
        })),
        { y: player.y, draw: () => drawPlayer(player, frame) }
      ].sort((a, b) => a.y - b.y);
      entities.forEach(entity => entity.draw());

      if (!prefersReducedMotion.matches) drawPetals(time);

      const npcInRange = NPC_PLACEMENTS.find(
        npc => npc.id === frame.npcInRange
      );
      if (npcInRange) {
        draw(
          'talk-bubble',
          npcInRange.x + TALK_BUBBLE_OFFSET.x,
          npcInRange.y + TALK_BUBBLE_OFFSET.y,
          { time }
        );
      }
      ctx.restore();

      return { x: -camera.x, y: -camera.y };
    }
  };
};
