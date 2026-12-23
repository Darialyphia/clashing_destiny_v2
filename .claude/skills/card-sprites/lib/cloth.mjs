import { add, dot, len, lerp, mul, norm, sub, cross } from './vectors.mjs';
import { GROUND } from './renderer.mjs';

const DEFAULTS = { drag: 0.02, gravity: 0.0045, bend: 0.15, iterations: 10 };

/** a body part the cloth cannot go through: a segment with a radius at each end */
export const capsule = (a, b, radiusA, radiusB = radiusA) => ({ a, b, radiusA, radiusB });

/**
 * A sheet of columns x rows points held together by springs
 * init(column, row) places each point, isPinned(column, row) tells which ones the body carries
 */
export class Cloth {
  constructor(columns, rows, init, isPinned, options = {}) {
    this.columns = columns;
    this.rows = rows;
    this.options = { ...DEFAULTS, ...options };
    this.points = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) this.points.push(init(i, j));
    // the previous positions: the speed is the difference (Verlet integration)
    this.previous = this.points.map(p => [...p]);
    this.pinned = this.points.map((_, n) =>
      isPinned(n % columns, Math.floor(n / columns))
    );
    this.springs = this.makeSprings();
  }

  makeSprings() {
    const { columns, rows } = this;
    const { bend } = this.options;
    const springs = [];
    const link = (a, b, stiffness) =>
      springs.push([a, b, len(sub(this.points[a], this.points[b])), stiffness]);
    const at = (i, j) => j * columns + i;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const hasRight = i + 1 < columns;
        const hasBelow = j + 1 < rows;
        if (hasRight) link(at(i, j), at(i + 1, j), 0.9);
        if (hasBelow) link(at(i, j), at(i, j + 1), 1);
        if (hasBelow && hasRight) {
          link(at(i, j), at(i + 1, j + 1), 0.35);
          link(at(i + 1, j), at(i, j + 1), 0.35);
        }
        // keep the next but one apart: the cloth resists folding
        if (i + 2 < columns) link(at(i, j), at(i + 2, j), bend);
        if (j + 2 < rows) link(at(i, j), at(i, j + 2), bend);
      }
    }
    return springs;
  }

  /** pins(column) places the pinned points, wind(point, index) is the speed of the air around a point */
  step(pins, colliders, wind) {
    this.move(pins, wind);
    const { iterations } = this.options;
    for (let n = 0; n < iterations; n++) {
      this.pullSprings();
      if (n % 3 === 2 || n === iterations - 1) this.collide(colliders);
    }
  }

  move(pins, wind) {
    const { drag, gravity } = this.options;
    const { points, previous } = this;
    for (let n = 0; n < points.length; n++) {
      const p = points[n];
      if (this.pinned[n]) {
        const target = pins(n % this.columns);
        previous[n] = [...p];
        points[n] = [...target];
        continue;
      }
      const air = wind(p, n);
      for (let axis = 0; axis < 3; axis++) {
        const speed = p[axis] - previous[n][axis];
        previous[n][axis] = p[axis];
        p[axis] += speed + (air[axis] - speed) * drag + (axis === 1 ? gravity : 0);
      }
    }
  }

  pullSprings() {
    for (const [a, b, length, stiffness] of this.springs) {
      const isAPinned = this.pinned[a];
      const isBPinned = this.pinned[b];
      if (isAPinned && isBPinned) continue;
      const A = this.points[a];
      const B = this.points[b];
      const dx = B[0] - A[0];
      const dy = B[1] - A[1];
      const dz = B[2] - A[2];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const share = isAPinned || isBPinned ? 1 : 0.5;
      const f = ((distance - length) / distance) * stiffness * share;
      if (!isAPinned) {
        A[0] += dx * f;
        A[1] += dy * f;
        A[2] += dz * f;
      }
      if (!isBPinned) {
        B[0] -= dx * f;
        B[1] -= dy * f;
        B[2] -= dz * f;
      }
    }
  }

  collide(colliders) {
    for (let n = 0; n < this.points.length; n++) {
      if (this.pinned[n]) continue;
      const p = this.points[n];
      for (const { a, b, radiusA, radiusB } of colliders) {
        const axis = sub(b, a);
        const t = Math.max(0, Math.min(1, dot(sub(p, a), axis) / (dot(axis, axis) || 1)));
        const nearest = add(a, mul(axis, t));
        const out = sub(p, nearest);
        const distance = len(out);
        const radius = lerp(radiusA, radiusB, t);
        if (distance >= radius || distance <= 1e-6) continue;
        const push = radius / distance;
        for (let k = 0; k < 3; k++) p[k] = nearest[k] + out[k] * push;
      }
      if (p[1] > GROUND) {
        const previous = this.previous[n];
        p[1] = GROUND;
        previous[0] = lerp(previous[0], p[0], 0.4);
        previous[2] = lerp(previous[2], p[2], 0.4);
      }
    }
  }

  /** the points with their normal and their [u, v] position on the sheet */
  vertices() {
    const { columns, rows, points } = this;
    const at = (i, j) =>
      points[
        Math.max(0, Math.min(rows - 1, j)) * columns +
          Math.max(0, Math.min(columns - 1, i))
      ];
    return points.map((p, n) => {
      const i = n % columns;
      const j = Math.floor(n / columns);
      const across = sub(at(i + 1, j), at(i - 1, j));
      const along = sub(at(i, j + 1), at(i, j - 1));
      return { p, n: norm(cross(across, along)), u: [i / (columns - 1), j / (rows - 1)] };
    });
  }
}
