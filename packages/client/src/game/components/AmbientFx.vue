<script setup lang="ts">
import {
  usePreferredReducedMotion,
  useRafFn,
  useResizeObserver
} from '@vueuse/core';

/**
 * Ambient life for the battlefield: sunlight shafts slowly fade in and out through the canopy,
 * leaves drift down from the trees (casting a shadow that joins them when they land)
 * and dust motes glitter where the light hits them.
 * Leaves and motes are drawn in the background art's pixel grid (2px per art pixel at 1920x1080).
 */

const ART_SIZE = { x: 1920, y: 1080 };
const ART_PIXEL = 2;

const MAX_LEAVES = 32;
// leaves are closer to the camera than the canopy, their pixels are bigger
const LEAF_SCALE = 2;
const MOTE_COUNT = 40;
const RAY_COUNT = 7;

// shafts are parallel, like sunlight: they come from the top left
const RAY_ANGLE = -0.42;
const RAY_DIRECTION = { x: -Math.sin(RAY_ANGLE), y: Math.cos(RAY_ANGLE) };
// shadows are cast away from the light
const SHADOW_DIRECTION = { x: 0.55, y: 0.85 };

const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(items: T[]) =>
  items[Math.floor(Math.random() * items.length)];
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

// o: outline, m: body, l: highlight
const LEAF_SHAPES = [
  ['....oooo.', '..oommllo', 'ooommmmlo', '..oommmo.', '....ooo..'],
  ['...ooo.', '..omllo', '.ommmlo', 'ommmmo.', 'ommmo..', '.oo....'],
  ['...oooooo.', 'oommmmmllo', '..oommmmo.', '....oooo..'],
  ['.ooo.', 'omllo', 'ommmo', '.ooo.']
];

type LeafPalette = { o: string; m: string; l: string };
// greens taken from the canopy, with a few autumn leaves for warmth
const LEAF_PALETTES: { palette: LeafPalette; weight: number }[] = [
  { palette: { o: '#2c3d3a', m: '#5c7a66', l: '#93ae8a' }, weight: 4 },
  { palette: { o: '#232f33', m: '#4a6358', l: '#7c977c' }, weight: 3 },
  { palette: { o: '#5a3c1e', m: '#c08f3a', l: '#efcd6a' }, weight: 2 },
  { palette: { o: '#4e2419', m: '#ad522c', l: '#de8a4a' }, weight: 1.5 }
];

const darken = (hex: string, amount: number) => {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number) =>
    Math.round(((value >> shift) & 0xff) * (1 - amount));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
};

const makeSprite = (
  shape: string[],
  colorOf: (char: string) => string | undefined
) => {
  const sprite = document.createElement('canvas');
  sprite.width = shape[0].length;
  sprite.height = shape.length;
  const ctx = sprite.getContext('2d')!;
  shape.forEach((row, y) => {
    [...row].forEach((char, x) => {
      const color = colorOf(char);
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    });
  });
  return sprite;
};

type LeafSprites = {
  front: HTMLCanvasElement;
  back: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
};

const buildLeafSprites = () =>
  LEAF_SHAPES.map(shape => ({
    shadow: makeSprite(shape, char => (char === '.' ? undefined : '#000')),
    variants: LEAF_PALETTES.map(({ palette, weight }) => ({
      weight,
      sprites: {
        front: makeSprite(shape, char => palette[char as keyof LeafPalette]),
        // the underside of a leaf is duller, it shows while the leaf flips
        back: makeSprite(shape, char => {
          const color = palette[char as keyof LeafPalette];
          return color ? darken(color, char === 'o' ? 0.1 : 0.3) : undefined;
        })
      }
    }))
  }));

// a soft white shaft: bright under the canopy, fading along its length and on its edges
const buildRaySprite = () => {
  const width = 32;
  const height = 128;
  const sprite = document.createElement('canvas');
  sprite.width = width;
  sprite.height = height;
  const ctx = sprite.getContext('2d')!;
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const along = smoothstep(0, 0.18, v) * Math.pow(1 - v, 1.3);
    for (let x = 0; x < width; x++) {
      const u = (x / (width - 1)) * 2 - 1;
      const across = Math.pow(Math.max(0, 1 - u * u), 1.6);
      const i = (y * width + x) * 4;
      image.data[i] = 255;
      image.data[i + 1] = 214;
      image.data[i + 2] = 128;
      image.data[i + 3] = Math.round(255 * along * across);
    }
  }
  ctx.putImageData(image, 0, 0);
  return sprite;
};

type Leaf = {
  sprites: LeafSprites;
  x: number;
  y: number;
  // 1 when it leaves the canopy, 0 once it lies on the ground
  altitude: number;
  fallSpeed: number;
  rotation: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  sway: number;
  swaySpeed: number;
  swayAmplitude: number;
  age: number;
  groundTime: number;
  restDuration: number;
};

type Mote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  twinkle: number;
  twinkleSpeed: number;
};

type Ray = {
  x: number;
  width: number;
  drift: number;
  intensity: number;
  age: number;
  delay: number;
  fadeIn: number;
  hold: number;
  fadeOut: number;
  // computed each frame
  alpha: number;
};

const root = useTemplateRef<HTMLElement>('root');
const raysCanvas = useTemplateRef<HTMLCanvasElement>('raysCanvas');
const leavesCanvas = useTemplateRef<HTMLCanvasElement>('leavesCanvas');
const reducedMotion = usePreferredReducedMotion();

const size = { width: 0, height: 0 };
let leafSprites: ReturnType<typeof buildLeafSprites> = [];
let raySprite: HTMLCanvasElement | null = null;
let leaves: Leaf[] = [];
let motes: Mote[] = [];
let rays: Ray[] = [];
let leafSpawnTimer = 0;
let time = 0;
const wind = { x: 0, y: 0, targetX: 6, targetY: 2, changeIn: 0 };

const pickLeafSprites = (): LeafSprites => {
  const shape = pick(leafSprites);
  const total = shape.variants.reduce((sum, v) => sum + v.weight, 0);
  let roll = Math.random() * total;
  const variant =
    shape.variants.find(v => (roll -= v.weight) < 0) ?? shape.variants[0];
  return { ...variant.sprites, shadow: shape.shadow };
};

const createLeaf = (prewarm = false): Leaf => {
  const { width, height } = size;
  const fromEdge = !prewarm && Math.random() < 0.4;
  let x: number;
  let y: number;
  if (fromEdge) {
    // blown in from upwind, off screen
    x = -12;
    y = random(-0.1, 0.8) * height;
  } else {
    // dropped from the canopy, which hugs the left and right of the board
    const side = Math.random() < 0.5 ? random(0, 0.3) : random(0.68, 1);
    x = side * width;
    y = random(0.02, 0.95) * height;
  }
  const leaf: Leaf = {
    sprites: pickLeafSprites(),
    x,
    y,
    altitude: 1,
    fallSpeed: random(0.06, 0.12),
    rotation: random(0, Math.PI * 2),
    spin: random(-1.4, 1.4),
    flip: random(0, Math.PI * 2),
    flipSpeed: random(1.5, 4),
    sway: random(0, Math.PI * 2),
    swaySpeed: random(0.8, 1.6),
    swayAmplitude: random(4, 10),
    age: 0,
    groundTime: 0,
    restDuration: random(2, 4)
  };
  if (prewarm) {
    leaf.altitude = random(0.2, 1);
    leaf.age = 10;
  }
  return leaf;
};

const createMote = (): Mote => ({
  x: random(0, size.width),
  y: random(0, size.height),
  vx: random(-1.5, 1.5),
  vy: random(-2.5, -0.5),
  twinkle: random(0, Math.PI * 2),
  twinkleSpeed: random(1, 2.5)
});

const resetRay = (ray: Ray, prewarm = false) => {
  const { width, height } = size;
  // spread the shafts' origins so that they cross the board, not just its edge
  const reach = height * Math.tan(-RAY_ANGLE);
  ray.x = random(-reach * 0.8, width - reach * 0.2);
  ray.width = random(18, 70);
  ray.drift = random(-3, 3);
  ray.intensity = random(0.25, 0.45);
  ray.fadeIn = random(5, 9);
  ray.hold = random(2, 7);
  ray.fadeOut = random(5, 9);
  ray.delay = random(0.5, 5);
  ray.age = prewarm ? random(0, ray.delay + ray.fadeIn + ray.hold) : 0;
  ray.alpha = 0;
};

const rayAlpha = (ray: Ray) => {
  const t = ray.age - ray.delay;
  if (t < 0) return 0;
  if (t < ray.fadeIn) return smoothstep(0, ray.fadeIn, t);
  if (t < ray.fadeIn + ray.hold) return 1;
  return 1 - smoothstep(0, ray.fadeOut, t - ray.fadeIn - ray.hold);
};

// how much a point is lit by the shafts, to make the motes sparkle in the light
const lightAt = (x: number, y: number) => {
  let light = 0;
  for (const ray of rays) {
    if (ray.alpha <= 0) continue;
    // distance from the shaft's axis, measured across it
    const dx = x - ray.x;
    const dy = y + size.height * 0.1;
    const across = dx * RAY_DIRECTION.y - dy * RAY_DIRECTION.x;
    const falloff = 1 - Math.abs(across) / (ray.width / 2);
    if (falloff > 0) light += falloff * ray.alpha * ray.intensity * 2;
  }
  return Math.min(1, light);
};

const resize = () => {
  const el = root.value;
  if (!el || !raysCanvas.value || !leavesCanvas.value) return;
  const { clientWidth, clientHeight } = el;
  // the background covers the board, so its pixels grow with the largest ratio
  const scale =
    Math.max(clientWidth / ART_SIZE.x, clientHeight / ART_SIZE.y) * ART_PIXEL;
  size.width = Math.ceil(clientWidth / scale);
  size.height = Math.ceil(clientHeight / scale);
  for (const canvas of [raysCanvas.value, leavesCanvas.value]) {
    canvas.width = size.width;
    canvas.height = size.height;
  }
};

const updateWind = (dt: number) => {
  wind.changeIn -= dt;
  if (wind.changeIn <= 0) {
    // mostly a gentle breeze, now and then a gust
    const gust = Math.random() < 0.2;
    wind.targetX = gust ? random(16, 26) : random(3, 10);
    wind.targetY = random(0.5, 4);
    wind.changeIn = gust ? random(1.5, 3) : random(4, 9);
  }
  const ease = 1 - Math.exp(-dt * 0.6);
  wind.x += (wind.targetX - wind.x) * ease;
  wind.y += (wind.targetY - wind.y) * ease;
};

const updateLeaves = (dt: number) => {
  const { width, height } = size;
  const maxLeaves = Math.round(
    MAX_LEAVES * Math.min(1, (width * height) / 518400)
  );
  leafSpawnTimer -= dt;
  if (leafSpawnTimer <= 0 && leaves.length < maxLeaves) {
    leaves.push(createLeaf());
    leafSpawnTimer = random(0.4, 1.4);
  }

  for (const leaf of leaves) {
    leaf.age += dt;
    if (leaf.altitude > 0) {
      const gustiness = 0.5 + wind.x / 20;
      leaf.sway += leaf.swaySpeed * dt;
      leaf.flip += leaf.flipSpeed * gustiness * dt;
      leaf.rotation += leaf.spin * gustiness * dt;
      // leaves high in the air catch more wind
      const carry = 0.4 + 0.6 * leaf.altitude;
      leaf.x +=
        (wind.x * carry + Math.sin(leaf.sway) * leaf.swayAmplitude) * dt;
      leaf.y +=
        (wind.y * carry +
          Math.cos(leaf.sway * 0.7) * leaf.swayAmplitude * 0.5) *
        dt;
      leaf.altitude = Math.max(0, leaf.altitude - leaf.fallSpeed * dt);
    } else {
      leaf.groundTime += dt;
      // settle flat, face up or down
      const settled = Math.round(leaf.flip / Math.PI) * Math.PI;
      leaf.flip += (settled - leaf.flip) * Math.min(1, dt * 6);
    }
  }

  leaves = leaves.filter(
    leaf =>
      leaf.groundTime < leaf.restDuration &&
      leaf.x < width + 16 &&
      leaf.y < height + 16 &&
      leaf.y > -40
  );
};

const updateMotes = (dt: number) => {
  for (const mote of motes) {
    mote.twinkle += mote.twinkleSpeed * dt;
    mote.x +=
      (mote.vx + wind.x * 0.15 + Math.sin(mote.twinkle * 0.5) * 1.5) * dt;
    mote.y += (mote.vy + wind.y * 0.15) * dt;
    if (mote.x > size.width + 2) mote.x = -2;
    if (mote.x < -2) mote.x = size.width + 2;
    if (mote.y < -2) mote.y = size.height + 2;
    if (mote.y > size.height + 2) mote.y = -2;
  }
};

const updateRays = (dt: number) => {
  for (const ray of rays) {
    ray.age += dt;
    ray.x += ray.drift * dt;
    if (ray.age > ray.delay + ray.fadeIn + ray.hold + ray.fadeOut) {
      resetRay(ray);
    }
    ray.alpha = rayAlpha(ray);
  }
};

const drawRays = () => {
  const ctx = raysCanvas.value?.getContext('2d');
  if (!ctx || !raySprite) return;
  ctx.clearRect(0, 0, size.width, size.height);
  ctx.globalCompositeOperation = 'lighter';
  const length = (size.height * 1.25) / Math.cos(RAY_ANGLE);
  // the canopy breathes: all the light swells and wanes a little together
  const breath = 0.85 + 0.15 * Math.sin(time * 0.25);
  for (const ray of rays) {
    if (ray.alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = ray.alpha * ray.intensity * breath;
    ctx.translate(ray.x, -size.height * 0.1);
    ctx.rotate(RAY_ANGLE);
    ctx.drawImage(raySprite, -ray.width / 2, 0, ray.width, length);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
};

const drawLeaves = () => {
  const ctx = leavesCanvas.value?.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size.width, size.height);

  const opacityOf = (leaf: Leaf) =>
    smoothstep(0, 1, leaf.age) *
    (1 -
      smoothstep(leaf.restDuration - 1.5, leaf.restDuration, leaf.groundTime));

  const drawSprite = (
    sprite: HTMLCanvasElement,
    leaf: Leaf,
    x: number,
    y: number,
    scale: number
  ) => {
    const flipScale = Math.max(0.3, Math.abs(Math.cos(leaf.flip)));
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(leaf.rotation);
    ctx.scale(scale, scale * flipScale);
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    ctx.restore();
  };

  // shadows first, so that no leaf is darkened by another's shadow
  for (const leaf of leaves) {
    const offset = 1 + leaf.altitude * 18;
    ctx.globalAlpha = opacityOf(leaf) * (0.35 - leaf.altitude * 0.15);
    drawSprite(
      leaf.sprites.shadow,
      leaf,
      leaf.x + SHADOW_DIRECTION.x * offset,
      leaf.y + SHADOW_DIRECTION.y * offset,
      LEAF_SCALE
    );
  }

  for (const leaf of leaves) {
    ctx.globalAlpha = opacityOf(leaf);
    const sprite =
      Math.cos(leaf.flip) >= 0 ? leaf.sprites.front : leaf.sprites.back;
    // closer to the camera while it is high in the air
    drawSprite(
      sprite,
      leaf,
      leaf.x,
      leaf.y,
      LEAF_SCALE * (1 + leaf.altitude * 0.3)
    );
  }

  ctx.fillStyle = '#fff0c2';
  for (const mote of motes) {
    const glimmer = 0.5 + 0.5 * Math.sin(mote.twinkle);
    const alpha = (0.08 + lightAt(mote.x, mote.y) * 0.9) * glimmer;
    if (alpha < 0.02) continue;
    ctx.globalAlpha = alpha;
    ctx.fillRect(Math.round(mote.x), Math.round(mote.y), 1, 1);
  }
  ctx.globalAlpha = 1;
};

const { pause, resume } = useRafFn(
  ({ delta }) => {
    // a hidden tab stops the loop: don't let everything jump when it comes back
    const dt = Math.min(delta / 1000, 0.1);
    time += dt;
    updateWind(dt);
    updateRays(dt);
    updateLeaves(dt);
    updateMotes(dt);
    drawRays();
    drawLeaves();
  },
  { immediate: false }
);

useResizeObserver(root, () => {
  resize();
  if (reducedMotion.value === 'reduce') drawRays();
});

onMounted(() => {
  leafSprites = buildLeafSprites();
  raySprite = buildRaySprite();
  resize();
  wind.x = wind.targetX;
  wind.y = wind.targetY;
  rays = Array.from({ length: RAY_COUNT }, () => {
    const ray = {} as Ray;
    resetRay(ray, true);
    return ray;
  });
  motes = Array.from({ length: MOTE_COUNT }, createMote);
  leaves = Array.from({ length: Math.round(MAX_LEAVES * 0.5) }, () =>
    createLeaf(true)
  );
  applyMotionPreference();
});

// with reduced motion, the light stays still and nothing falls
const applyMotionPreference = () => {
  if (reducedMotion.value === 'reduce') {
    pause();
    leaves = [];
    for (const ray of rays) ray.alpha = 0.7;
    drawRays();
    drawLeaves();
  } else {
    resume();
  }
};
watch(reducedMotion, applyMotionPreference);
</script>

<template>
  <div ref="root" class="ambient-fx">
    <canvas ref="raysCanvas" class="rays" />
    <canvas ref="leavesCanvas" class="leaves" />
  </div>
</template>

<style scoped lang="postcss">
.ambient-fx {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.rays {
  mix-blend-mode: screen;
}

.leaves {
  image-rendering: pixelated;
}
</style>
