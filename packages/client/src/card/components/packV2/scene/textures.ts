import * as THREE from 'three';

const createCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d')! };
};

/** A deterministic random generator, so the runes look the same on every visit. */
export const seededRandom = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
};

/** Draws one made-up rune: a few angular strokes inside a cell. */
const drawRune = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  random: () => number
) => {
  const point = () =>
    [
      x + Math.round(random() * 2) * (size / 2),
      y + Math.round(random() * 2) * (size / 2)
    ] as const;
  ctx.beginPath();
  ctx.moveTo(x + size / 2, y);
  ctx.lineTo(x + size / 2, y + size);
  const strokes = 2 + Math.floor(random() * 3);
  for (let i = 0; i < strokes; i++) {
    ctx.moveTo(...point());
    ctx.lineTo(...point());
  }
  ctx.stroke();
};

const toTexture = (canvas: HTMLCanvasElement) => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/** A soft white dot, for sprites and particles. */
export const createGlowTexture = () => {
  const size = 128;
  const { canvas, ctx } = createCanvas(size, size);
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return toTexture(canvas);
};

/** Thin beams of light fanning out from the center, white on transparent: the god-rays of a legendary reveal. */
export const createGodRayTexture = () => {
  const size = 512;
  const { canvas, ctx } = createCanvas(size, size);
  const random = seededRandom(7);
  const center = size / 2;
  ctx.globalCompositeOperation = 'lighter';
  const RAYS = 26;
  for (let i = 0; i < RAYS; i++) {
    const angle = (i / RAYS) * Math.PI * 2 + random() * 0.15;
    const width = 0.025 + random() * 0.06;
    const length = center * (0.6 + random() * 0.4);
    const gradient = ctx.createRadialGradient(
      center,
      center,
      0,
      center,
      center,
      length
    );
    gradient.addColorStop(0, `rgba(255,255,255,${0.5 + random() * 0.4})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(center, center);
    ctx.arc(center, center, length, angle - width, angle + width);
    ctx.closePath();
    ctx.fill();
  }
  return toTexture(canvas);
};

/** The carved circle of runes on top of the altar, white on transparent: the material tints it. */
export const createRuneRingTexture = () => {
  const size = 1024;
  const { canvas, ctx } = createCanvas(size, size);
  const random = seededRandom(7);
  const center = size / 2;
  ctx.strokeStyle = 'white';
  ctx.lineCap = 'square';

  const circle = (radius: number, width: number) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.stroke();
  };
  circle(500, 6);
  circle(470, 3);
  circle(360, 3);
  circle(335, 6);
  circle(150, 4);

  // the rune band between the two outer circles
  const runeCount = 28;
  ctx.lineWidth = 5;
  for (let i = 0; i < runeCount; i++) {
    const angle = (i / runeCount) * Math.PI * 2;
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(angle);
    drawRune(ctx, -22, -455, 44, random);
    ctx.restore();
  }

  // a star joining the inner circles
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 7; i++) {
    const angle = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
    const x = center + Math.cos(angle) * 335;
    const y = center + Math.sin(angle) * 335;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  return toTexture(canvas);
};

/** A band of runes wrapping around the altar's column. */
export const createRuneBandTexture = () => {
  const { canvas, ctx } = createCanvas(2048, 128);
  const random = seededRandom(13);
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 5;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 18, canvas.width, 3);
  ctx.fillRect(0, canvas.height - 21, canvas.width, 3);
  for (let x = 30; x < canvas.width - 60; x += 85) {
    drawRune(ctx, x, 40, 48, random);
  }
  return toTexture(canvas);
};

/** A rough, dark stone. */
export const createStoneTexture = () => {
  const size = 256;
  const { canvas, ctx } = createCanvas(size, size);
  const random = seededRandom(3);
  ctx.fillStyle = '#2b2733';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2500; i++) {
    const shade = Math.floor(random() * 40);
    ctx.fillStyle = `rgba(${shade},${shade},${shade + 8},0.35)`;
    ctx.fillRect(random() * size, random() * size, 2 + random() * 4, 2);
  }
  // a few cracks
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    let x = random() * size;
    let y = random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 5; j++) {
      x += (random() - 0.5) * 40;
      y += (random() - 0.5) * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const texture = toTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

/** The back of a pack: the front's silhouette, filled with a dark crest. */
export const createPackBackTexture = (image: CanvasImageSource) => {
  const width = 190;
  const height = 196;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, width, height);
  ctx.globalCompositeOperation = 'source-atop';

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#2a1d45');
  gradient.addColorStop(1, '#120c22');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#c9a45c';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 28, width - 28, height - 48);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width / 2, height / 2 + 6, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width / 2, height / 2 - 40);
  ctx.lineTo(width / 2 + 30, height / 2 + 6);
  ctx.lineTo(width / 2, height / 2 + 52);
  ctx.lineTo(width / 2 - 30, height / 2 + 6);
  ctx.closePath();
  ctx.stroke();

  const texture = toTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  return texture;
};
