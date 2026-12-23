/**
 * Smears, rings, shards and sparks
 * Every effect draws in a scene { buffer, lines, stamps }. Colors are the flat fx materials of the palette.
 * z is the depth: negative to go behind the body, positive to go in front
 */
import { surface, triangle } from './renderer.mjs';
import { DEG, hash, lerp } from './vectors.mjs';

const FACING = [0, 0, 1];

// parts are numbers: the renderer draws a contour where two different parts overlap
const PARTS = { crescent: 40, ring: 52, burst: 54, shard: 60 };

/** how a crescent ages, one state per frame: draw it SOLID, then the next ones on the following frames */
export const SMEAR = { SOLID: 0, SHATTERING: 1, COOLING: 2, SHARDS: 3 };
// [head, middle, tail] colors for each state
const SMEAR_COLORS = [
  ['fxW', 'fxE', 'fxG'],
  ['fxW', 'fxE', 'fxG'],
  ['fxE', 'fxG', 'fxO'],
  ['fxO', 'fxB', 'fxD']
];
const SMEAR_WIDTH = [1, 0.92, 0.62, 0.36];
const SMEAR_GROWTH = [1, 1.015, 1.03, 1.045];
// where each lengthwise strand of the smear starts, and how much paler it is than its neighbours
const STRAND_STARTS = [0.3, 0.08, 0.4, 0.16, 0.34, 0.04];
const STRAND_TONES = [0.1, 0, 0.17, 0.03, 0.13, 0];

/**
 * the smear of a swing: an arc of ellipse, thin at from and thick at to, both angles in degrees
 * (0 is right, 90 is down). Its tail is torn into strands, then it shatters into pieces that cool down
 */
export const crescent = (
  scene,
  {
    center: [cx, cy],
    rx,
    ry,
    from,
    to,
    width,
    state = SMEAR.SOLID,
    pieces = 7,
    seed = 0,
    // how fast it gets thick: lower is sooner
    taper = 0.62,
    // depth at both ends, and how much the arc tilts toward the viewer (to go around the body)
    zFrom = 0,
    zTo = 14,
    tilt = 0,
    // pushes the whole smear back
    back = 0,
    // tells apart smears that overlap
    id = 0
  }
) => {
  const columns = 12;
  const rows = 72;
  const scale = SMEAR_WIDTH[state];
  const vertices = [];
  for (let j = 0; j < rows; j++) {
    const t = j / (rows - 1);
    const angle = lerp(from, to, t) * DEG;
    const blunt = t > 0.93 ? lerp(1, 0.72, (t - 0.93) / 0.07) : 1;
    const thickness = width * scale * Math.pow(t, taper) * blunt;
    // a cooling smear shrinks toward its middle rather than its outer edge
    const inset = state > 1 ? (((1 - scale) * width * 0.35) / rx) * t : 0;
    for (let i = 0; i < columns; i++) {
      const v = i / (columns - 1);
      const k = SMEAR_GROWTH[state] - ((1 - v) * thickness) / rx - inset;
      vertices.push({
        p: [
          cx + Math.cos(angle) * rx * k,
          cy + Math.sin(angle) * ry * k,
          lerp(zFrom, zTo, t) + tilt * Math.sin(angle) - back
        ],
        n: FACING,
        u: [t, v]
      });
    }
  }

  const [head, middle, tail] = SMEAR_COLORS[state];
  const isHole = (t, v, strand) => {
    // two rows of pieces while it shatters
    const row = state === SMEAR.SHATTERING && v > 0.5 ? 0.5 : 0;
    const along = t * pieces + v * 0.55 + seed + row;
    const inPiece = ((along % 1) + 1) % 1;
    const piece = Math.floor(along) + row * 9;
    const h = Math.abs(Math.sin(piece * 12.98 + seed * 7) * 43758.5) % 1;
    if (state === SMEAR.SOLID) return t < STRAND_STARTS[strand];
    if (state === SMEAR.SHATTERING) {
      const isGap = inPiece < 0.14 + 0.1 * h || (v < 0.25 && h > 0.6);
      return isGap || (Math.abs(v - 0.5) < 0.08 && h > 0.35);
    }
    if (state === SMEAR.COOLING) return inPiece < 0.32 + 0.2 * h || v < 0.45 * h;
    return inPiece < 0.52 + 0.25 * h || t < 0.12;
  };
  surface(scene.buffer, vertices, columns, rows, PARTS.crescent + id, ([t, v]) => {
    const strand = Math.floor(v * 5.999);
    if (isHole(t, v, strand)) return null;
    const isStranded = state <= SMEAR.SHATTERING;
    const heat = t + (v - 0.5) * 0.16 - (isStranded ? STRAND_TONES[strand] : 0);
    return [heat > 0.56 ? head : heat > 0.34 ? middle : tail, 1];
  });
};

/** a flat polygon on the screen */
const polygon = ({ buffer }, points, material, z, part) => {
  const vertices = points.map(([x, y]) => ({
    p: [x, y - z * buffer.camera, z],
    n: FACING,
    u: [0, 0]
  }));
  for (let i = 1; i < vertices.length - 1; i++) {
    triangle(buffer, vertices[0], vertices[i], vertices[i + 1], part, () => [
      material,
      1
    ]);
  }
};

/** a shockwave. gap (0 to 1) breaks it into arcs as it fades, from and to only draw a part of it */
export const ring = (
  { buffer },
  x,
  y,
  rx,
  ry,
  width,
  material,
  { gap = 0, arcs = 7, seed = 0, z = -18, from = 0, to = 360 } = {}
) => {
  const steps = 90;
  const vertices = [];
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i <= steps; i++) {
      const angle = lerp(from, to, i / steps) * DEG;
      vertices.push({
        p: [
          x + Math.cos(angle) * (rx - (j ? 0 : width)),
          y + Math.sin(angle) * (ry - (j ? 0 : (width * ry) / rx)) - z * buffer.camera,
          z
        ],
        n: FACING,
        u: [i / steps, j]
      });
    }
  }
  surface(buffer, vertices, steps + 1, 2, PARTS.ring, ([t]) => {
    const along = t * arcs + seed;
    const isGap =
      gap && along % 1 < gap + 0.35 * (hash(Math.floor(along), seed + 3) - 0.5);
    return isGap ? null : [material, 1];
  });
};

/** the spikes of an impact, between two angles */
export const burst = (
  scene,
  x,
  y,
  count,
  innerRadius,
  outerRadius,
  material,
  { from = -200, to = 20, seed = 1, z = 30 } = {}
) => {
  for (let i = 0; i < count; i++) {
    const angle = lerp(from, to, (i + 0.5) / count) * DEG;
    const length = lerp(innerRadius, outerRadius, hash(i, seed));
    const spread = ((0.5 * (to - from)) / count) * DEG * 1.1;
    const at = (a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r];
    polygon(
      scene,
      [
        at(angle - spread, innerRadius * 0.8),
        at(angle, length),
        at(angle + spread, innerRadius * 0.8),
        [x, y]
      ],
      material,
      z,
      PARTS.burst
    );
  }
};

const SHARD_COLORS = ['fxW', 'fxE', 'fxG', 'fxO', 'fxB', 'fxD'];
/** chips thrown by an impact: age is the number of frames since it, they fall, shrink and cool down */
export const shards = (
  scene,
  x,
  y,
  count,
  age,
  {
    from = -170,
    to = -10,
    minSpeed = 3,
    maxSpeed = 8,
    gravity = 0.55,
    life = 7,
    size = 3,
    seed = 5,
    z = 28,
    floor = 82
  } = {}
) => {
  for (let i = 0; i < count; i++) {
    const progress = age / (life * (0.6 + 0.6 * hash(i, seed + 4)));
    if (progress >= 1) continue;
    const angle = lerp(from, to, hash(i, seed)) * DEG;
    const speed = lerp(minSpeed, maxSpeed, hash(i, seed + 1));
    const distance = (speed * (1 - Math.pow(0.8, age))) / 0.2;
    const px = x + Math.cos(angle) * distance;
    const py = Math.min(
      floor,
      y + Math.sin(angle) * distance + gravity * age * age * 0.5
    );
    const r = size * (1 - progress * 0.7) * (0.6 + 0.7 * hash(i, seed + 2));
    const material = SHARD_COLORS[Math.min(5, Math.floor(progress * 5.2))];
    if (r < 1.15) {
      scene.stamps.push({ rows: [material.at(-1)], x: px, y: py, z });
      continue;
    }
    const spin = angle + age * (hash(i, seed + 3) - 0.5) * 1.4;
    const [cos, sin] = [Math.cos(spin), Math.sin(spin)];
    polygon(
      scene,
      [
        [px + cos * r * 1.5, py + sin * r * 1.5],
        [px - sin * r * 0.6, py + cos * r * 0.6],
        [px - cos * r * 1.1, py - sin * r * 1.1],
        [px + sin * r * 0.6, py - cos * r * 0.6]
      ],
      material,
      z,
      PARTS.shard + i
    );
  }
};

/** by size, from 1 to 3 */
export const SPARKS = [
  ['.W.', 'WEW', '.W.'],
  ['..W..', '..E..', 'WEWEW', '..E..', '..W..'],
  ['...W...', '...W...', '..WEW..', 'WWEWEWW', '..WEW..', '...W...', '...W...']
];
/** a four pointed star */
export const spark = ({ stamps }, x, y, size, z = 60) =>
  stamps.push({ rows: SPARKS[size - 1], x, y, left: -size, top: -size, z });
