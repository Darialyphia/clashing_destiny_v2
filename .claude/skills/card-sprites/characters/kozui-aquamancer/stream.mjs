import { createWater, drop, immerse, stream } from '../../lib/water.mjs';
import { DEG, hash, lerp } from '../../lib/vectors.mjs';

/**
 * The stream he controls, as points [x, y, z, width] from its free end over his raised hand to the drops at his feet:
 * down his left side, behind his back, out of his lowered hand, around his right side, then under him
 */
export const READY_STREAM = [
  [62, 59, -9, 1],
  [66.5, 60.5, -9, 1.3],
  [64, 64.5, -9, 1.4],
  [56, 67, -9, 2],
  [48, 70, -9, 3.4],
  [43.5, 77, -9, 4.4],
  [42.5, 85, -9, 5],
  [48, 88, -9, 4.6],
  [56, 84, -9, 4],
  [66, 85, -9, 4],
  [75, 87, -9, 4.2],
  [82, 89, -9, 3],
  [82.5, 96, -9, 2],
  [78, 102, -9, 1.9],
  [70, 107, -9, 2.4],
  [60, 105, -9, 2],
  [57, 101, -9, 2],
  [58, 98, -9, 0.6]
];
/** the light on it: deep behind his back, bright where it swings away from him */
export const READY_SHADE = [
  0, 0, 0, 0, 0.1, 0.25, 0.4, 0.7, 0.9, 0.9, 0.8, 0.25, 0.1, 0.45, 0.8, 0.4, 0.15, 0
];

/** the value of a list at a position along it, from 0 to 1 */
export const along = values => t => {
  const at = Math.max(0, Math.min(1, t)) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(at));
  return lerp(values[i], values[i + 1], at - i);
};

/** thin at both ends, thickest at a position from 0 to 1 */
export const swell =
  (width, thickest = 0.5, end = 0.4) =>
  t => {
    const rise = t < thickest ? t / thickest : (1 - t) / (1 - thickest);
    return lerp(end, width, Math.sin((Math.max(0, rise) * Math.PI) / 2));
  };
/**
 * points on an arc of ellipse, from an angle to another in degrees (0 is right, 90 is down)
 * around: the lower half goes in front of the body and the upper half behind it, otherwise it is all at z
 */
export const arc = ({
  center: [cx, cy],
  rx,
  ry = rx,
  from,
  to,
  width,
  z = -9,
  around = false
}) => {
  const count = Math.max(4, Math.ceil(Math.abs(to - from) / 20));
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const a = lerp(from, to, t) * DEG;
    const thickness = typeof width === 'function' ? width(t) : width;
    const depth = around ? Math.sin(a) * 9 : z;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, depth, thickness];
  });
};

/** drops thrown from a point: age is the number of frames since then, they slow down, fall and shrink */
export const spray = (
  water,
  x,
  y,
  count,
  age,
  {
    from = -160,
    to = -20,
    slow = 3,
    fast = 8,
    gravity = 0.8,
    life = 7,
    size = 4,
    seed = 5,
    floor = 114,
    isFront = true
  } = {}
) => {
  for (let i = 0; i < count; i++) {
    const progress = age / (life * (0.6 + 0.6 * hash(i, seed + 4)));
    if (progress >= 1 || age < 0) continue;
    const angle = lerp(from, to, hash(i, seed)) * DEG;
    const distance =
      (lerp(slow, fast, hash(i, seed + 1)) * (1 - Math.pow(0.85, age))) / 0.15;
    const px = x + Math.cos(angle) * distance;
    const py = y + Math.sin(angle) * distance + (gravity * age * age) / 2;
    if (py > floor) continue;
    const wanted = size * (0.5 + 0.6 * hash(i, seed + 2)) * (1 - progress * 0.75);
    drop(water, px, py, Math.max(1, wanted), {
      isFront,
      isDim: progress > 0.7
    });
  }
};

/** the crown thrown up by water hitting the ground: jets that rise, lean outward and fall back */
export const splash = (
  water,
  x,
  age,
  {
    count = 7,
    height = 30,
    spread = 20,
    width = 3.4,
    life = 6,
    seed = 2,
    ground = 114,
    foam = 0.9,
    z = 9
  } = {}
) => {
  const progress = age / life;
  if (progress >= 1 || age < 0) return;
  // up fast, down slowly
  const lift = Math.sin(Math.PI * Math.pow(0.12 + progress * 0.88, 0.62));
  for (let i = 0; i < count; i++) {
    const lean = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const own = 0.6 + 0.4 * hash(i, seed) - 0.35 * Math.abs(lean);
    const top = height * own * lift;
    const footX = x + lean * spread * (0.35 + 0.2 * progress);
    const tipX = x + lean * spread * (0.55 + 0.75 * progress);
    const thickness = width * (1 - 0.55 * progress) * (0.75 + 0.5 * hash(i, seed + 1));
    stream(
      water,
      [
        [footX, ground - 0.5, z, thickness],
        [lerp(footX, tipX, 0.3), ground - top * 0.45, z, thickness * 0.85],
        [lerp(footX, tipX, 0.65), ground - top * 0.82, z, thickness * 0.55],
        [tipX, ground - top, z, 0.4]
      ],
      {
        ...{
          foam: t => foam * (1 - progress) * (0.35 + 0.65 * t),
          seed: seed + i,
          glints: 0
        },
        ...{
          torn: t => Math.max(0, progress * 1.1 - 0.35 + t * 0.25),
          flow: age * 0.2
        }
      }
    );
  }
};

/** a flat ring of water that spreads on the ground */
export const ripple = (
  water,
  x,
  rx,
  width,
  { torn = 0, foam = 0, seed = 1, ground = 112.5 } = {}
) => {
  const ellipse = { center: [x, ground], rx, ry: Math.min(3, rx * 0.14) };
  stream(water, arc({ ...ellipse, from: 180, to: 360, width: width * 0.7, z: -9 }), {
    ...{ torn, foam, seed, ripple: 0.3, glints: 0 }
  });
  stream(water, arc({ ...ellipse, from: 180, to: 0, width, z: 9 }), {
    ...{ torn, foam, seed: seed + 1, ripple: 0.3, glints: 0 }
  });
};

export { createWater, drop, immerse, stream };
