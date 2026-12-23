/**
 * A small software renderer that ends in pixel art
 * 1. shapes are drawn as triangles in a Buffer, 4 times larger than the sprite: each point keeps a material, a light
 *    tone, a depth and the part it belongs to
 * 2. toPixels() reduces it to the sprite: one material per pixel, a few flat light levels, no stray pixels, contours
 *    between overlapping parts, 1px line art, and a black outline
 */
import { add, cross, dot, lerp, mul, norm, sub, TAU } from './vectors.mjs';
import { COVERAGE_WEIGHTS, RAMPS, TONE_OFFSETS } from './palette.mjs';

// the canvas every frame is drawn on
export const WIDTH = 130;
export const HEIGHT = 130;
// where the model's origin is on the canvas, and how large a unit of the model is, in pixels
const DEFAULT_VIEW = { x: 15, y: 31, zoom: 1 };
// where the feet stand in the model. The default view puts them 15px above the bottom, like most sprites of the game
export const GROUND = 82.6;

const SCALE = 4;
const BUFFER_WIDTH = WIDTH * SCALE;
const BUFFER_HEIGHT = HEIGHT * SCALE;
const NOTHING_BEHIND = -1e9;

// from the top left, toward the viewer
const LIGHT = norm([-0.5, -0.72, 0.5]);
/** how lit a surface is, from 0 to 1 */
export const lit = normal => 0.5 + 0.5 * dot(normal, LIGHT);

// the most a fragment can move itself toward the viewer
const MAX_DEPTH_BIAS = 7;

export class Buffer3D {
  /** camera: how much depth moves things down the screen, seen from slightly above */
  constructor(camera = 0.15, view = DEFAULT_VIEW) {
    this.camera = camera;
    this.view = view;
    // nothing is drawn below this height
    this.floor = 1e9;
    this.depth = new Float32Array(BUFFER_WIDTH * BUFFER_HEIGHT).fill(NOTHING_BEHIND);
    this.material = new Array(BUFFER_WIDTH * BUFFER_HEIGHT).fill(null);
    this.tone = new Float32Array(BUFFER_WIDTH * BUFFER_HEIGHT);
    this.part = new Int16Array(BUFFER_WIDTH * BUFFER_HEIGHT);
    // height under which a part is crumbling to dust, null when it is whole: see crumble()
    this.dissolveHeight = () => null;
  }

  /** a point of the model on the canvas */
  project([x, y, z = 0]) {
    const { view, camera } = this;
    return [view.x + x * view.zoom, view.y + (y + z * camera) * view.zoom];
  }
}

/** the fragment of a part turning to dust from the top down: null once it is gone */
const crumble = (buffer, part, x, y, fragment) => {
  const height = buffer.dissolveHeight(part);
  if (height == null) return fragment;
  const noise =
    Math.sin(Math.floor(x / SCALE / 2) * 12.9898 + Math.floor(y / SCALE / 2) * 78.233) *
    43758.5453;
  const { view } = buffer;
  const edge =
    ((y + 0.5) / SCALE - view.y) / view.zoom + (noise - Math.floor(noise) - 0.5) * 9;
  if (edge < height) return null;
  return edge < height + 7 ? ['sand', fragment[1] + 0.1, 0] : fragment;
};

/**
 * draws a triangle of vertices { p: position, n: normal, u: [u, v] }
 * shade(uv, normal) returns [material, tone, depth bias = 0], or null for a hole
 * over: a part it covers even when that part is nearer
 */
export const triangle = (buffer, A, B, C, part, shade, over = null) => {
  const [p, q, r] = [A, B, C].map(({ p: point }) => {
    const [x, y] = buffer.project(point);
    return [x * SCALE, y * SCALE, point[2]];
  });
  const floor = buffer.project([0, buffer.floor])[1] * SCALE;
  const area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
  if (Math.abs(area) < 1e-6) return;

  const left = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0])));
  const right = Math.min(BUFFER_WIDTH - 1, Math.ceil(Math.max(p[0], q[0], r[0])));
  const top = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1])));
  const bottom = Math.min(BUFFER_HEIGHT - 1, Math.ceil(Math.max(p[1], q[1], r[1])));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const wb = ((px - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (py - p[1])) / area;
      const wc = ((q[0] - p[0]) * (py - p[1]) - (px - p[0]) * (q[1] - p[1])) / area;
      const wa = 1 - wb - wc;
      if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;

      const at = y * BUFFER_WIDTH + x;
      const z = wa * p[2] + wb * q[2] + wc * r[2];
      const isOver = over !== null && buffer.part[at] === over;
      if (!isOver && z <= buffer.depth[at] - MAX_DEPTH_BIAS) continue;
      if (py > floor) continue;

      const mix = (a, b, c) => wa * a + wb * b + wc * c;
      const normal = norm([0, 1, 2].map(k => mix(A.n[k], B.n[k], C.n[k])));
      const uv = [mix(A.u[0], B.u[0], C.u[0]), mix(A.u[1], B.u[1], C.u[1])];
      const shaded = shade(uv, normal);
      if (!shaded) continue;
      const depth = z + (shaded[2] || 0);
      if (!isOver && depth <= buffer.depth[at]) continue;
      const fragment = crumble(buffer, part, x, y, shaded);
      if (!fragment) continue;

      buffer.depth[at] = depth;
      buffer.material[at] = fragment[0];
      buffer.tone[at] = fragment[1];
      buffer.part[at] = part;
    }
  }
};

/** a surface of columns x rows vertices, closed on itself when it wraps */
export const surface = (
  buffer,
  vertices,
  columns,
  rows,
  part,
  shade,
  wraps = false,
  over = null
) => {
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < (wraps ? columns : columns - 1); i++) {
      const next = (i + 1) % columns;
      const a = vertices[j * columns + i];
      const b = vertices[j * columns + next];
      const c = vertices[(j + 1) * columns + i];
      const d = vertices[(j + 1) * columns + next];
      triangle(buffer, a, b, c, part, shade, over);
      triangle(buffer, b, d, c, part, shade, over);
    }
  }
};

/** a round limb along points, with a radius at each one and rounded ends */
export const tube = (buffer, points, radii, part, shade, segments = 12) => {
  const last = points.length - 1;
  const start = norm(sub(points[0], points[1]));
  const end = norm(sub(points[last], points[last - 1]));
  const path = [
    add(points[0], mul(start, radii[0] * 0.95)),
    add(points[0], mul(start, radii[0] * 0.6)),
    ...points,
    add(points[last], mul(end, radii[last] * 0.6)),
    add(points[last], mul(end, radii[last] * 0.95))
  ];
  const widths = [
    radii[0] * 0.1,
    radii[0] * 0.75,
    ...radii,
    radii[last] * 0.75,
    radii[last] * 0.1
  ];
  const vertices = path.flatMap((point, j) => {
    const along = norm(
      sub(path[Math.min(j + 1, path.length - 1)], path[Math.max(j - 1, 0)])
    );
    const a = norm(cross(along, Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const b = cross(along, a);
    return Array.from({ length: segments }, (_, i) => {
      const angle = (i / segments) * Math.PI * 2;
      const n = add(mul(a, Math.cos(angle)), mul(b, Math.sin(angle)));
      return { p: add(point, mul(n, widths[j])), n, u: [i / segments, (j - 2) / last] };
    });
  });
  surface(buffer, vertices, segments, path.length, part, shade, true);
};

/** a body through oriented ellipses { c: center, ax, az: axes, rx, rz: radii } */
export const loft = (buffer, rings, part, shade, segments = 16) => {
  const vertices = rings.flatMap(({ c, ax, az, rx, rz }, j) =>
    Array.from({ length: segments }, (_, i) => {
      const angle = (i / segments) * Math.PI * 2;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      return {
        p: add(c, add(mul(ax, x * rx), mul(az, z * rz))),
        n: norm(add(mul(ax, x / rx), mul(az, z / rz))),
        u: [i / segments, j / (rings.length - 1)]
      };
    })
  );
  surface(buffer, vertices, segments, rings.length, part, shade, true);
};

export const ball = (
  buffer,
  center,
  [rx, ry, rz],
  part,
  shade,
  ax = [1, 0, 0],
  ay = [0, 1, 0],
  az = [0, 0, 1]
) => {
  const columns = 14;
  const rows = 9;
  const vertices = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const angle = (i / columns) * Math.PI * 2;
      const pitch = (j / (rows - 1)) * Math.PI;
      const x = Math.sin(pitch) * Math.cos(angle);
      const y = -Math.cos(pitch);
      const z = Math.sin(pitch) * Math.sin(angle);
      vertices.push({
        p: add(center, add(mul(ax, x * rx), add(mul(ay, y * ry), mul(az, z * rz)))),
        n: norm(add(mul(ax, x / rx), add(mul(ay, y / ry), mul(az, z / rz)))),
        u: [i / columns, j / (rows - 1)]
      });
    }
  }
  surface(buffer, vertices, columns, rows, part, shade, true);
};

/**
 * Pixels
 */

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];
const STAMP_PART = 99;
const LINE_PART = 98;
const SIZE = WIDTH * HEIGHT;

const indexOf = (x, y) =>
  x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT ? -1 : y * WIDTH + x;
const forEachPixel = visit => {
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) visit(y * WIDTH + x, x, y);
};
const isEffect = material => !!material && material.startsWith('fx');
const isShaded = material =>
  !isEffect(material) && material !== 'eye' && material !== 'glow';
// the brightest is 0
const toLevel = tone =>
  tone > 0.8 ? 0 : tone > 0.62 ? 1 : tone > 0.43 ? 2 : tone > 0.25 ? 3 : 4;

/** one material per pixel: the one covering most of it, or nothing when it is mostly empty */
const sample = buffer => {
  const image = {
    material: new Array(SIZE).fill(null),
    tone: new Float32Array(SIZE),
    depth: new Float32Array(SIZE).fill(NOTHING_BEHIND),
    part: new Int16Array(SIZE),
    // colors set directly, by stamps and line art
    raw: new Array(SIZE).fill(null)
  };
  forEachPixel((k, x, y) => {
    const covering = new Map();
    let covered = 0;
    for (let j = 0; j < SCALE; j++) {
      for (let i = 0; i < SCALE; i++) {
        const at = (y * SCALE + j) * BUFFER_WIDTH + x * SCALE + i;
        const material = buffer.material[at];
        if (!material) continue;
        covered++;
        const key = `${material}|${buffer.part[at]}`;
        const entry = covering.get(key) || {
          material,
          part: buffer.part[at],
          weight: 0,
          count: 0,
          tone: 0,
          depth: 0
        };
        entry.count++;
        entry.weight += COVERAGE_WEIGHTS[material] || 1;
        entry.tone += buffer.tone[at];
        entry.depth += buffer.depth[at];
        covering.set(key, entry);
      }
    }
    if (covered < SCALE * SCALE * 0.45) return;
    let best = null;
    for (const entry of covering.values())
      if (!best || entry.weight > best.weight) best = entry;
    image.material[k] = best.material;
    image.tone[k] = best.tone / best.count;
    image.depth[k] = best.depth / best.count;
    image.part[k] = best.part;
  });
  return image;
};

/** merges the specks of body or faded trail stranded inside or beside a smear */
const removeCrumbs = ({ material, tone, depth, part }) => {
  const seen = new Uint8Array(SIZE);
  const groupOf = k =>
    !material[k] ? null : isEffect(material[k]) ? material[k] : 'body';
  const copy = (k, from) => {
    material[k] = material[from];
    depth[k] = depth[from];
    part[k] = part[from];
  };

  for (let start = 0; start < SIZE; start++) {
    if (seen[start] || !material[start]) continue;
    const group = groupOf(start);
    const island = [start];
    const around = {};
    seen[start] = 1;
    for (let head = 0; head < island.length; head++) {
      const x = island[head] % WIDTH;
      const y = (island[head] - x) / WIDTH;
      for (const [dx, dy] of NEIGHBOURS) {
        const q = indexOf(x + dx, y + dy);
        if (q < 0 || !material[q]) continue;
        if (groupOf(q) !== group)
          around[isEffect(material[q]) ? material[q] : 'body'] = q;
        else if (!seen[q]) {
          seen[q] = 1;
          island.push(q);
        }
      }
    }

    const effect = Object.keys(around).find(name => name !== 'body');
    if (group === 'body') {
      if (island.length > 10 || !effect) continue;
      for (const k of island) {
        copy(k, around[effect]);
        tone[k] = tone[around[effect]];
      }
      continue;
    }
    // the darkest trail colors read as dirt when they are small
    const isDark = /[DN]$/.test(group);
    if (island.length > (isDark ? 14 : 4) || (!effect && island.length > 4)) continue;
    for (const k of island) {
      if (effect && !isDark) copy(k, around[effect]);
      else {
        material[k] = null;
        depth[k] = NOTHING_BEHIND;
      }
    }
  }
};

/** the light level of each pixel, with the shadow parts cast on each other and lit edges */
const light = ({ material, tone, depth, part }) => {
  const levels = new Int8Array(SIZE).fill(-1);
  forEachPixel((k, x, y) => {
    if (!material[k]) return;
    let value = tone[k] + (TONE_OFFSETS[material[k]] || 0);
    if (isShaded(material[k])) {
      let shadow = 0;
      let count = 0;
      for (let j = -3; j <= 3; j++) {
        for (let i = -3; i <= 3; i++) {
          if (i * i + j * j > 10 || (!i && !j)) continue;
          const q = indexOf(x + i, y + j);
          count++;
          if (q < 0 || !material[q] || isEffect(material[q]) || part[q] === part[k])
            continue;
          const above = depth[q] - depth[k];
          if (above > 0.8 && above < 14) shadow += j < 0 ? 1.35 : 0.7;
        }
      }
      value -= (0.75 * shadow) / count;

      const isOpen = (dx, dy) => {
        const q = indexOf(x + dx, y + dy);
        return (
          q < 0 || !material[q] || isEffect(material[q]) || depth[q] < depth[k] - 3.5
        );
      };
      if (isOpen(-1, 0) || isOpen(0, -1)) value += 0.13;
      else if (isOpen(1, 0) || isOpen(0, 1)) value -= 0.13;
    }
    levels[k] = toLevel(value);
  });

  // a pixel alone in its light level takes the one around it
  for (let pass = 0; pass < 2; pass++) {
    const cleaned = levels.slice();
    forEachPixel((k, x, y) => {
      if (levels[k] < 0 || material[k] === 'eye') return;
      const counts = {};
      let same = 0;
      for (const [dx, dy] of NEIGHBOURS) {
        const q = indexOf(x + dx, y + dy);
        if (q < 0 || material[q] !== material[k] || levels[q] < 0) continue;
        counts[levels[q]] = (counts[levels[q]] || 0) + 1;
        same++;
      }
      if (same < 3 || counts[levels[k]]) return;
      cleaned[k] = +Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    });
    levels.set(cleaned);
  }
  return levels;
};

/**
 * hand drawn pixels: rows of palette letters, from left and top pixels away from a point of the model
 * over: a part it covers even when that part is nearer
 * inside: only drawn over something, never past the silhouette
 */
const drawStamp = ({ material, depth, part, raw }, stamp, buffer) => {
  const { left = 0, top = 0 } = stamp;
  const [x, y] = buffer.project([stamp.x, stamp.y]).map(Math.round);
  stamp.rows.forEach((row, j) => {
    [...row].forEach((letter, i) => {
      if (letter === '.') return;
      const q = indexOf(x + left + i, y + top + j);
      if (q < 0) return;
      const isHidden = material[q] && depth[q] > stamp.z && part[q] !== stamp.over;
      if (isHidden || (stamp.inside && !material[q])) return;
      material[q] = 'raw';
      raw[q] = letter;
      depth[q] = stamp.z;
      part[q] = STAMP_PART;
    });
  });
};

/** the edges of a part passing over another: black when it is far in front, its darkest color otherwise */
const drawContours = ({ material, depth, part, raw }, pixels) => {
  const result = pixels.slice();
  forEachPixel((k, x, y) => {
    if (!material[k] || raw[k] || isEffect(material[k]) || material[k] === 'eye') return;
    let gap = 0;
    for (const [dx, dy] of NEIGHBOURS) {
      const q = indexOf(x + dx, y + dy);
      if (q < 0 || !material[q] || part[q] === part[k] || isEffect(material[q])) continue;
      gap = Math.max(gap, depth[q] - depth[k]);
    }
    if (gap > 5) result[k] = '#';
    else if (gap > 1.3) result[k] = RAMPS[material[k]][4];
  });
  return result;
};

/** the pixels a line goes through, without the doubled corners that make it look thick */
const traceLine = (points, buffer) => {
  const steps = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const [ax, ay] = buffer.project(a.p);
    const [bx, by] = buffer.project(b.p);
    const count = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 3)
    );
    for (let s = 0; s <= count; s++) {
      const t = s / count;
      const x = Math.floor(lerp(ax, bx, t));
      const y = Math.floor(lerp(ay, by, t));
      const last = steps.at(-1);
      if (last && last.x === x && last.y === y) continue;
      steps.push({ x, y, z: lerp(a.p[2], b.p[2], t), tone: lerp(a.t, b.t, t) });
    }
  }
  for (let i = 1; i < steps.length - 1; i++) {
    const [before, here, after] = [steps[i - 1], steps[i], steps[i + 1]];
    const isCorner =
      (before.x === here.x || before.y === here.y) &&
      (after.x === here.x || after.y === here.y) &&
      before.x !== after.x &&
      before.y !== after.y;
    if (isCorner) steps.splice(i--, 1);
  }
  return steps;
};

/**
 * 1px line art { pts: [{ p, t: tone }], m: material, ... }
 * tol: how far behind a surface it still shows; with a part, only over that part
 * inside: only drawn over something, never past the silhouette
 */
const drawLine = ({ material, depth, part, raw }, pixels, line, buffer) => {
  const ramp = RAMPS[line.m || 'trim'];
  const floor = buffer.project([0, buffer.floor])[1];
  for (const { x, y, z, tone } of traceLine(line.pts, buffer)) {
    const k = indexOf(x, y);
    if (k < 0 || y > floor) continue;
    const isOverAnotherPart = line.part != null && part[k] !== line.part;
    const tolerance = isOverAnotherPart ? 0.2 : (line.tol ?? 1.3);
    if (material[k] && depth[k] > z + tolerance) continue;
    if (isEffect(material[k]) && depth[k] > z - 4) continue;
    if (!material[k] && line.inside) continue;
    pixels[k] = ramp[toLevel(tone)];
    if (!material[k]) {
      material[k] = 'raw';
      depth[k] = z;
      part[k] = LINE_PART;
    }
    raw[k] = pixels[k];
  }
};

const drawOutline = ({ material }, pixels) => {
  forEachPixel((k, x, y) => {
    if (material[k]) return;
    const touches = NEIGHBOURS.some(([dx, dy]) => {
      const q = indexOf(x + dx, y + dy);
      return q >= 0 && material[q];
    });
    if (touches) pixels[k] = '#';
  });
};

/** the finished frame, as a string of palette letters */
export const toPixels = (buffer, { stamps = [], lines = [] } = {}) => {
  const image = sample(buffer);
  removeCrumbs(image);
  const levels = light(image);
  for (const stamp of stamps) drawStamp(image, stamp, buffer);
  const flat = image.material.map((material, k) =>
    material ? image.raw[k] || RAMPS[material][levels[k]] : '.'
  );
  const pixels = drawContours(image, flat);
  for (const line of lines) drawLine(image, pixels, line, buffer);
  drawOutline(image, pixels);
  return pixels.join('');
};
