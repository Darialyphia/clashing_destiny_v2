/**
 * Water: streams, drops and splashes, painted straight on the pixels of the sprite
 * Under the black outline: a bright rim, a darker heart with streaks that flow, and a few glints
 * Everything is in canvas pixels. A point with z > 0 goes in front of the body, the others behind it
 */
import { outline } from './puppet.mjs';
import { HEIGHT, WIDTH } from './renderer.mjs';
import { hash, lerp } from './vectors.mjs';

const SIZE = WIDTH * HEIGHT;
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];

const indexOf = (x, y) =>
  x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT ? -1 : y * WIDTH + x;

export const createWater = () => ({
  back: new Array(SIZE).fill('.'),
  front: new Array(SIZE).fill('.')
});

/** the body, as a frame of palette letters, between the two layers of the water, all in the same black outline */
export const immerse = (body, { back, front }) =>
  outline(
    [...body].map((letter, k) => {
      if (front[k] !== '.') return front[k];
      return letter === '.' ? back[k] : letter;
    })
  ).join('');

/**
 * how many pixels a streak is long, and after how many streaks the pattern repeats
 * a flow of 1 moves the water by a whole pattern: a clip that loops has to end on an integer
 */
const STREAK = 6;
const PATTERN = 4;
const mod = (n, m) => ((n % m) + m) % m;
const ease = t => t * t * (3 - 2 * t);
/** detail makes it finer: detail * repeat has to be an integer, for the pattern to repeat */
const noise = (position, v, seed, detail = 1, repeat = PATTERN) => {
  const u = position * detail;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [fu, fv] = [ease(u - i), ease(v - j)];
  const at = (a, b) => hash(mod(a, repeat * detail) + b * 31, seed);
  return lerp(
    lerp(at(i, j), at(i + 1, j), fu),
    lerp(at(i, j + 1), at(i + 1, j + 1), fu),
    fv
  );
};

const STEP = 0.4;
/** evenly spaced points on a smooth curve through others, which can have any number of coordinates */
const trace = points => {
  const at = i => points[Math.max(0, Math.min(points.length - 1, i))];
  const curve = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const count = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 6));
    for (let s = 0; s < count; s++) {
      const t = s / count;
      curve.push(
        p1.map(
          (_, n) =>
            0.5 *
            (2 * p1[n] +
              (p2[n] - p0[n]) * t +
              (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t +
              (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t * t * t)
        )
      );
    }
  }
  curve.push(points.at(-1));

  const spaced = [];
  let length = 0;
  curve.forEach((point, i) => {
    if (i) length += Math.hypot(point[0] - curve[i - 1][0], point[1] - curve[i - 1][1]);
    if (!spaced.length || length >= spaced.length * STEP) spaced.push({ point, length });
  });
  return spaced;
};

const valueAt = (value, along) => (typeof value === 'function' ? value(along) : value);

// a stream that crosses itself further along than this shows an edge there
const CROSSING = 14;

/**
 * a ribbon of water through points [x, y, z, width]
 * these are numbers, or functions of how far along the stream they apply (0 to 1):
 * - shade: 0 is bright, 1 is the deep water behind the body
 * - foam: 1 is a white crest
 * - torn: 0 is whole, up to 1 where nothing is left
 * flow moves the pattern, ripple is how much the edges wave, in pixels
 * varied: the pattern doesn't repeat along the stream. For a big one that lives for a few frames, not for a loop
 */
export const stream = (
  water,
  points,
  {
    shade = 0,
    foam = 0,
    torn = 0,
    flow = 0,
    ripple = 0.8,
    seed = 0,
    glints = 1,
    varied = false
  } = {}
) => {
  const curve = trace(points);
  const total = curve.at(-1).length || 1;
  const texture = (u, v, layer, detail) =>
    noise(u, v, seed + layer, detail, varied ? 64 : PATTERN);
  const nearest = new Array(SIZE).fill(null);

  curve.forEach(({ point: [x, y, z, width], length }, i) => {
    const [nextX, nextY] = curve[Math.min(curve.length - 1, i + 1)].point;
    const [lastX, lastY] = curve[Math.max(0, i - 1)].point;
    const angle = Math.atan2(nextY - lastY, nextX - lastX);
    const reach = Math.max(0, width) + ripple * 2 + 1;
    for (let py = Math.floor(y - reach); py <= Math.ceil(y + reach); py++) {
      for (let px = Math.floor(x - reach); px <= Math.ceil(x + reach); px++) {
        const k = indexOf(px, py);
        if (k < 0) continue;
        const [dx, dy] = [px + 0.5 - x, py + 0.5 - y];
        const distance = Math.hypot(dx, dy);
        const across = -Math.sin(angle) * dx + Math.cos(angle) * dy;
        const side = across / Math.max(0.6, width);
        const u = length / STREAK - flow * PATTERN;
        const edge = side > 0 ? 9 : 4;
        const wave =
          ripple * (2.6 * texture(u, edge, 5, 1.5) + texture(u, edge, 6, 3) - 1.6);
        const gap = distance - Math.max(width > 0.25 ? 0.58 : 0, width + wave);
        if (gap > 0) continue;
        const known = nearest[k];
        const isBetter =
          !known ||
          (Math.abs(known.length - length) > CROSSING ? z > known.z : gap < known.gap);
        if (isBetter) nearest[k] = { gap, length, side, z, u, width };
      }
    }
  });

  // tears it apart
  nearest.forEach((spot, k) => {
    if (!spot) return;
    const tear = valueAt(torn, spot.length / total);
    if (!tear) return;
    // the pieces are longer than they are wide, along the way the water goes
    const v = (spot.side * spot.width) / 3 + 20;
    const hold =
      0.65 * texture(spot.u, v, 11, 0.75) + 0.35 * texture(spot.u, v * 1.6, 12, 2);
    if (hold < 0.12 + tear * 0.75) nearest[k] = null;
  });

  // how many pixels from the edge, up to 3
  const depth = new Uint8Array(SIZE);
  const isEdge = (spot, x, y, level) =>
    NEIGHBOURS.some(([dx, dy]) => {
      const q = indexOf(x + dx, y + dy);
      if (q < 0) return false;
      const other = nearest[q];
      if (!other) return true;
      const isCrossing =
        Math.abs(other.length - spot.length) > CROSSING && other.z < spot.z;
      return isCrossing || (level > 1 && depth[q] === level - 1);
    });
  for (let level = 1; level <= 3; level++) {
    const found = [];
    nearest.forEach((spot, k) => {
      if (!spot || depth[k]) return;
      if (level === 3 || isEdge(spot, k % WIDTH, Math.floor(k / WIDTH), level))
        found.push(k);
    });
    for (const k of found) depth[k] = level;
  }

  nearest.forEach((spot, k) => {
    if (!spot) return;
    const along = spot.length / total;
    const dark = valueAt(shade, along);
    const white = valueAt(foam, along);
    const across = (spot.side * spot.width) / 2.4 + 12;
    const streak =
      0.62 * texture(spot.u, across, 1, 1) + 0.38 * texture(spot.u, across * 2, 2, 2.5);
    const layer = spot.z > 0 ? water.front : water.back;
    layer[k] = colorOf(depth[k], dark, white, streak);
  });

  if (glints) drawGlints(water, nearest, curve, { flow, seed, shade, total, glints });
};

const colorOf = (depth, dark, white, streak) => {
  if (white > 0) {
    const heat = white + (streak - 0.5) * 0.7 - (depth - 1) * 0.16;
    if (heat > 0.72) return 'W';
    if (heat > 0.55) return 'h';
    if (heat > 0.38) return 'g';
    if (heat > 0.24) return 'a';
  }
  if (depth === 1) {
    const value = dark + (streak - 0.5) * 0.3;
    return value > 0.78 ? 'd' : value > 0.5 ? 'c' : 'a';
  }
  const value = dark * 0.6 + (streak - 0.5) * 1.15 + 0.38 + (depth === 3 ? 0.06 : 0);
  if (value < 0.26) return 'a';
  if (value < 0.56) return 'b';
  if (value < 0.78) return dark > 0.45 && streak < 0.5 ? 'd' : 'e';
  return 'f';
};

const GLINTS = [
  ['.g', 'Wg', 'g.'],
  ['gW', 'gg'],
  ['.gg', 'gW.'],
  ['g', 'g']
];
/** small reflections that travel with the water */
const drawGlints = (water, nearest, curve, { flow, seed, shade, total, glints }) => {
  const pattern = STREAK * PATTERN;
  const spacing = pattern / 2;
  const count = Math.ceil(total / spacing) + 1;
  for (let i = -1; i < count; i++) {
    const kind = mod(i, 2);
    const drift = mod(flow * PATTERN * STREAK, pattern);
    const start = Math.floor(drift / spacing);
    const n = i - start;
    const which = Math.floor(hash(mod(n, 2) + 3, seed) * GLINTS.length);
    const length =
      i * spacing + (drift - start * spacing) + hash(mod(n, 2), seed + 2) * 6;
    if (length < 3 || length > total - 2) continue;
    if (valueAt(shade, length / total) > 0.5 || kind >= glints * 2) continue;
    const { point } = curve[Math.min(curve.length - 1, Math.round(length / STEP))];
    const side = hash(mod(n, 2), seed + 6) > 0.5 ? 1 : -1;
    const next = curve[Math.min(curve.length - 1, Math.round(length / STEP) + 2)].point;
    const angle = Math.atan2(next[1] - point[1], next[0] - point[0]);
    const offset = Math.max(0, point[3] - 1) * side;
    const x = Math.round(point[0] - Math.sin(angle) * offset);
    const y = Math.round(point[1] + Math.cos(angle) * offset);
    GLINTS[which].forEach((row, j) =>
      [...row].forEach((letter, column) => {
        const k = indexOf(x + column - 1, y + j - 1);
        if (letter === '.' || k < 0 || !nearest[k]) return;
        const layer = nearest[k].z > 0 ? water.front : water.back;
        layer[k] = letter;
      })
    );
  }
};

/** by size, from 1 to 4 */
const DROPS = [
  ['a'],
  ['g', 'a'],
  ['.a.', 'aga', '.b.'],
  ['..g.', '.aWg', 'abba', '.aa.']
];
/** falling drops are longer, dim ones are about to vanish */
export const drop = (water, x, y, size, { isFront = true, isDim = false } = {}) => {
  if (size < 1) return;
  const rows = DROPS[Math.min(4, Math.round(size)) - 1];
  const layer = isFront ? water.front : water.back;
  rows.forEach((row, j) =>
    [...row].forEach((letter, i) => {
      const k = indexOf(
        Math.round(x) + i - (row.length >> 1),
        Math.round(y) + j - (rows.length >> 1)
      );
      if (letter === '.' || k < 0) return;
      layer[k] = isDim ? (letter === 'W' || letter === 'g' ? 'a' : 'b') : letter;
    })
  );
};

// how far from the path of a drawn stream its pixels can be
const DRAWN_REACH = 9;
const isGlint = letter => 'ghW'.includes(letter);
/**
 * makes a stream drawn by hand flow: its shape swings a little, while its own colors travel along its path
 * - drawing: a frame with only the stream. points: its path, see stream()
 * - covered: a frame with the same stream as it goes behind the body, where the drawing has nothing
 * returns a function of how far in the loop (0 to 1, 0 is the drawing itself) with travel: how many pixels the
 * water covers in a loop, and sway: how many pixels the stream swings
 */
export const createDrift = ({ drawing, points, covered, seed = 0 }) => {
  const whole = [...drawing].map((letter, k) => (letter === '.' ? covered[k] : letter));
  const curve = trace(points);
  const total = curve.at(-1).length;
  const frameAt = curve.map(({ point: [x, y] }, i) => {
    const next = curve[Math.min(curve.length - 1, i + 2)].point;
    const last = curve[Math.max(0, i - 2)].point;
    return { x, y, angle: Math.atan2(next[1] - last[1], next[0] - last[0]) };
  });
  const spots = [];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      let best = null;
      frameAt.forEach((middle, i) => {
        const distance = Math.hypot(x + 0.5 - middle.x, y + 0.5 - middle.y);
        if (distance < (best?.distance ?? DRAWN_REACH)) best = { distance, i };
      });
      if (!best) continue;
      const { x: cx, y: cy, angle } = frameAt[best.i];
      const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const forward = cos * dx + sin * dy;
      spots.push({
        x,
        y,
        i: best.i,
        angle,
        forward,
        across: cos * dy - sin * dx
      });
    }
  }

  /** the color that arrives at a spot once the water has moved by some pixels */
  const upstream = ({ i, forward, across }, travel) => {
    const n = Math.max(0, Math.min(frameAt.length - 1, i - Math.round(travel / STEP)));
    const { x, y, angle } = frameAt[n];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const k = indexOf(
      Math.floor(x + cos * forward - sin * across),
      Math.floor(y + sin * forward + cos * across)
    );
    return whole[k] ?? '.';
  };

  return (progress, { travel = 12, sway = 1 } = {}) => {
    if (progress === 0) return [...drawing];
    const layer = new Array(SIZE).fill('.');
    for (const spot of spots) {
      const { x, y, i, angle, across } = spot;
      const length = i * STEP;
      const swing =
        sway *
        (Math.sin(progress * Math.PI * 2 - length * 0.13) + Math.sin(length * 0.13));
      const source = indexOf(
        x + Math.round(Math.sin(angle) * swing),
        y - Math.round(Math.cos(angle) * swing)
      );
      const own = whole[source] ?? '.';
      if (own === '.') continue;
      // the ends stay where they are
      const reach = travel * Math.min(1, length / 20, (total - length) / 20);
      // a part of the water at a time goes back to where the next loop starts
      const isBack = noise(length / 6, across / 4 + 20, seed + 3) * 0.8 + 0.1 < progress;
      const arriving = upstream(spot, reach * (isBack ? progress - 1 : progress));
      const isRim = NEIGHBOURS.some(([dx, dy]) => {
        const [sx, sy] = [source % WIDTH, Math.floor(source / WIDTH)];
        return (whole[indexOf(sx + dx, sy + dy)] ?? '.') === '.';
      });
      const still = isGlint(own) ? 'a' : own;
      layer[indexOf(x, y)] =
        arriving === '.' || (isRim && !isGlint(arriving)) ? still : arriving;
    }
    return layer;
  };
};
