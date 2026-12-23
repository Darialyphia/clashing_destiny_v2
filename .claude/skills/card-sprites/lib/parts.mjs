// pieces a character is built from: limbs, line art, armour plates
import { lit, surface, triangle } from './renderer.mjs';
import { add, cross, DEG, dot, len, lerp, mul, norm, sub } from './vectors.mjs';

/** more contrast around the middle light level, so a curved plate shows distinct bands */
export const sharpen = (tone, contrast = 1.45, middle = 0.55) =>
  middle + (tone - middle) * contrast;

/** where the elbow or knee goes, bending toward pole. Returns [joint, end], the end pulled back within reach */
export const bendLimb = (start, end, upperLength, lowerLength, pole) => {
  const reach = (upperLength + lowerLength) * 0.995;
  let along = sub(end, start);
  let distance = len(along);
  if (distance > reach) {
    end = add(start, mul(along, reach / distance));
    along = sub(end, start);
    distance = reach;
  }
  const direction = norm(along);
  const side = norm(sub(pole, mul(direction, dot(pole, direction))));
  const forward =
    (upperLength * upperLength - lowerLength * lowerLength + distance * distance) /
    (2 * distance);
  const out = Math.sqrt(Math.max(0, upperLength * upperLength - forward * forward));
  return [add(start, add(mul(direction, forward), mul(side, out))), end];
};

/**
 * 1px line art lit by a normal, or by normal(index) for each point
 * light brightens it, the other options are those of the renderer's lines (m: material, tol, inside, part)
 */
export const artLine = ({ lines }, points, normal, { light = 0, ...options } = {}) =>
  lines.push({
    ...options,
    pts: points.map((p, i) => ({
      p,
      t: lit(typeof normal === 'function' ? normal(i) : normal) + light
    }))
  });

/**
 * a curved armour plate hanging around a center, in the frame (out, forward, up), with a white rim
 * shape: angle it spans on each side, radius and height at the top and at the hem,
 * and how the hem comes to a point: tip (outward), flick (upward), drop (downward)
 */
export const plate = (scene, center, out, forward, up, shape, part, dim = 0) => {
  const columns = 17;
  const rows = 9;
  const { angle, topRadius, hemRadius, top, hem } = shape;
  const { tip = 0, flick = 0, drop = 0, tol = 1.3 } = shape;

  const at = (s, t) => {
    const a = s * angle * DEG;
    const point = Math.pow(1 - Math.abs(s), 1.25);
    const radius = lerp(topRadius, hemRadius, t) + tip * t * t * point;
    const height =
      lerp(top, hem, t) + flick * t * t * t * (0.35 + 0.65 * point) - drop * t * point;
    const direction = add(mul(out, Math.cos(a)), mul(forward, Math.sin(a)));
    return add(center, add(mul(direction, radius), mul(up, height)));
  };

  const vertices = [];
  const e = 0.04;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const s = (i / (columns - 1)) * 2 - 1;
      const t = j / (rows - 1);
      const across = sub(at(Math.min(1, s + e), t), at(Math.max(-1, s - e), t));
      const down = sub(at(s, Math.min(1, t + e)), at(s, Math.max(0, t - e)));
      let n = norm(cross(across, down));
      if (dot(n, add(out, mul(up, 1.2))) < 0) n = mul(n, -1);
      vertices.push({ p: at(s, t), n, u: [s, t] });
    }
  }
  surface(scene.buffer, vertices, columns, rows, part, ([s, t], n) => {
    const isBack = n[2] < -0.12;
    const ridge = Math.abs(s) < 0.07 ? 0.14 : 0;
    const tone = lit(n[2] < 0 ? mul(n, -1) : n) - dim - (isBack ? 0.25 : 0);
    return [isBack ? 'goldD' : 'gold', tone + ridge - (1 - t) * 0.1];
  });

  const rim = { m: dim > 0.15 ? 'rimD' : 'rim', tol, part };
  const hemLine = Array.from({ length: 27 }, (_, i) => at(i / 13 - 1, 1));
  artLine(scene, hemLine, add(mul(out, 0.6), mul(up, 0.9)), {
    ...rim,
    light: -dim * 0.6
  });
  for (const s of [-1, 1]) {
    artLine(
      scene,
      [0, 0.35, 0.7, 1].map(t => at(s, t)),
      add(mul(forward, s), mul(up, 0.4)),
      { ...rim, light: -dim - 0.1 }
    );
  }
};

/**
 * a domed plate: a band of ellipsoid around out, from a pitch down to another (90 is the top), with a pointed hem
 * shape: radius, height, from, to, tip, hasGem, and rim: the material of its edge
 */
export const dome = (scene, center, out, forward, up, shape, part, dim = 0) => {
  const columns = 21;
  const rows = 10;
  const { radius, height, from, to, tip = 0, hasGem = false } = shape;
  const { rim = dim > 0.15 ? 'rimD' : 'rim' } = shape;

  const at = (s, t) => {
    const a = s * 104 * DEG;
    const point = Math.pow(1 - Math.abs(s), 1.4);
    const pitch = (lerp(from, to, t) - tip * 9 * point * t * t) * DEG;
    const r = radius * (1 + 0.1 * t * t);
    const direction = add(mul(out, Math.cos(a)), mul(forward, Math.sin(a)));
    return {
      p: add(
        center,
        add(mul(direction, Math.cos(pitch) * r), mul(up, Math.sin(pitch) * height))
      ),
      n: norm(add(mul(direction, Math.cos(pitch) / r), mul(up, Math.sin(pitch) / height)))
    };
  };

  const vertices = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const s = (i / (columns - 1)) * 2 - 1;
      const t = j / (rows - 1);
      vertices.push({ ...at(s, t), u: [s, t] });
    }
  }
  surface(scene.buffer, vertices, columns, rows, part, ([s, t], n) => {
    if (n[2] < -0.35) return ['goldD', 0.3 - dim];
    if (hasGem && Math.abs(s - 0.42) * 5 + Math.abs(t - 0.62) * 6 < 0.95) {
      return ['rune', 0.8];
    }
    return ['gold', sharpen(lit(n), 1.25, 0.6) - dim];
  });

  scene.lines.push({
    pts: Array.from({ length: 31 }, (_, i) => at(i / 15 - 1, 1)).map(({ p, n }) => ({
      p,
      t: lit(n) + 0.08 - dim * 0.7
    })),
    m: rim,
    tol: 1.4
  });
};

/** a triangle of a single light, for spikes and fins */
export const facet = ({ buffer }, a, b, c, part, material, tone) => {
  const [A, B, C] = [a, b, c].map(p => ({ p, n: [0, 0, 1], u: [0, 0] }));
  triangle(buffer, A, B, C, part, () => [material, tone]);
};
