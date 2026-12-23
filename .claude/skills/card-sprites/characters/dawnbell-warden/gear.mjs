import { artLine } from '../../lib/parts.mjs';
import { ball, lit, loft, surface, tube } from '../../lib/renderer.mjs';
import {
  add,
  cross,
  dot,
  len,
  lerp,
  mul,
  norm,
  sub,
  TAU,
  vlerp
} from '../../lib/vectors.mjs';
import { HAFT_LENGTH } from './skeleton.mjs';

const PARTS = { haft: 30, chain: 33, bell: 35, clapper: 36, shield: 40 };
export const isBellPart = part => part === PARTS.bell || part === PARTS.clapper;

const shaded =
  (material, shade = 0) =>
  (_, n) => [material, lit(n) - shade];

const BELL_LENGTH = 17.5;
const LIP_RADIUS = 11.2;
// [position from the crown to the mouth, radius]
const BELL_PROFILE = [
  [0, 2.2],
  [0.05, 3.6],
  [0.12, 5],
  [0.24, 5.9],
  [0.42, 6.4],
  [0.6, 7],
  [0.74, 7.9],
  [0.86, 9.2],
  [0.95, 10.6],
  [1, LIP_RADIUS]
];
const bellRadius = t => {
  let i = 0;
  while (i < BELL_PROFILE.length - 2 && BELL_PROFILE[i + 1][0] < t) i++;
  const [[fromT, from], [toT, to]] = [BELL_PROFILE[i], BELL_PROFILE[i + 1]];
  return lerp(from, to, (t - fromT) / (toT - fromT));
};

/** polished metal: hard bands of light across the curve, x going from the lit side (-1) to the other (1) */
const METAL_BANDS = [
  [-0.93, 0.55],
  [-0.42, 0.95],
  [-0.05, 0.7],
  [0.38, 0.52],
  [0.72, 0.34],
  [0.93, 0.15],
  [Infinity, 0.35]
];
const metal = x => METAL_BANDS.find(([limit]) => x < limit)[1];

/**
 * the great bell, from its crown toward its mouth
 * flash: a flat effect material over all of it. isHot: lit from the inside. clap: moves the clapper
 */
export const drawBell = (
  scene,
  crown,
  direction,
  { flash, isHot, clap = [0, 0] } = {}
) => {
  const { buffer } = scene;
  const view = [0, -buffer.camera, 1];
  let right = cross(direction, view);
  right = len(right) < 0.15 ? [1, 0, 0] : norm(right);
  let front = norm(cross(right, direction));
  if (dot(front, view) < 0) front = mul(front, -1);
  const at = t => add(crown, mul(direction, t * BELL_LENGTH));

  let toLight = norm([-0.8, -0.45, 0.25]);
  toLight = norm(sub(toLight, mul(direction, dot(toLight, direction))));

  const shadeWall = ([around, t], n) => {
    if (flash) return [flash, 1];
    const isInside = dot(n, view) < -0.02;
    if (isInside && isHot) return ['glow', t < 0.5 ? 0.9 : t < 0.76 ? 0.7 : 0.5];
    if (isInside) return ['bellIn', 0.1 + 0.62 * (1 - t) + (1 - lit(n)) * 0.12];

    const tone =
      metal(-dot(n, toLight) + (t > 0.78 ? 0.1 : 0) - (t < 0.14 ? 0.15 : 0)) + 0.1;
    // the engraving: a gem in a four pointed star
    const angle = (((around - 0.25 + 1.5) % 1) - 0.5) * TAU;
    if (Math.abs(angle) < 1.2) {
      const dx = Math.abs(angle * bellRadius(t));
      const dy = Math.abs((t - 0.47) * BELL_LENGTH);
      if (dx + dy < 2) return ['rune', 0.9];
      if (dx + dy < 3.3) return ['band', 0.75];
      if ((dx < 0.55 || dy < 0.5) && dx + dy < 5.6) return ['band', 0.7];
    }
    const isBetween = (from, to) => t > from && t < to;
    if (isBetween(0.2, 0.27) || isBetween(0.66, 0.73)) return ['band', tone + 0.06];
    if (isBetween(0.27, 0.31) || isBetween(0.73, 0.77)) return ['bellD', tone - 0.2];
    if (t > 0.93) return ['band', tone + 0.12];
    return ['bell', tone];
  };
  const rings = Array.from({ length: 21 }, (_, i) => {
    const radius = bellRadius(i / 20);
    return { c: at(i / 20), ax: right, az: front, rx: radius, rz: radius };
  });
  loft(buffer, rings, PARTS.bell, shadeWall, 28);

  if (flash) {
    ball(buffer, at(1.1), [2.7, 2.7, 2.7], PARTS.clapper, () => [flash, 1]);
  } else {
    const around = (angle, radius) =>
      add(mul(right, Math.cos(angle) * radius), mul(front, Math.sin(angle) * radius));
    artLine(
      scene,
      Array.from({ length: 31 }, (_, i) =>
        add(at(1), around((i / 30) * TAU, LIP_RADIUS))
      ),
      i => add(around((i / 30) * TAU, 1), [0, -0.5, 0]),
      { m: 'rim', tol: 1.2, light: -0.05, isBell: true }
    );
    const clapper = add(at(1.1), add(mul(right, clap[0]), mul(front, clap[1])));
    ball(buffer, clapper, [2.7, 2.7, 2.7], PARTS.clapper, shaded('gold'));
  }
  ball(buffer, sub(crown, direction), [2.1, 2.1, 2.1], PARTS.bell, (_, n) => [
    flash || 'band',
    lit(n)
  ]);
};

const drawChain = ({ buffer }, from, to, sag, flash) => {
  const count = Math.max(2, Math.round(len(sub(to, from)) / 2.1));
  const middle = add(vlerp(from, to, 0.5), [0, sag, 0]);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = vlerp(vlerp(from, middle, t), vlerp(middle, to, t), t);
    // links seen from the front, then from the side
    const isWide = i % 2 === 1;
    const radius = isWide ? 1.25 : 0.85;
    ball(buffer, p, [radius, radius, radius], PARTS.chain + (i % 2), (_, n) => [
      flash || (isWide ? 'link' : 'trimD'),
      lit(n) - (isWide ? 0 : 0.2)
    ]);
  }
};

/** the haft in the right hand, its chain and the bell */
export const drawFlail = (scene, k, options = {}) => {
  const { buffer } = scene;
  const onHaft = distance => add(k.right.hand, mul(k.haftDirection, distance));
  const pastTip = distance => add(k.haftTip, mul(k.haftDirection, distance));
  tube(
    buffer,
    [onHaft(-5), onHaft(HAFT_LENGTH - 1)],
    [1.15, 1.15],
    PARTS.haft,
    ([, t], n) => [Math.floor(t * 9) % 3 === 0 ? 'gold' : 'haft', lit(n)],
    8
  );
  ball(buffer, onHaft(-5.4), [1.8, 1.8, 1.8], PARTS.haft, shaded('gold'));
  ball(buffer, k.haftTip, [1.9, 1.9, 1.9], PARTS.haft, shaded('gold', -0.05));
  tube(
    buffer,
    [pastTip(1), pastTip(3), pastTip(6.5)],
    [1.1, 1.3, 0.3],
    PARTS.haft,
    shaded('gold'),
    8
  );
  drawChain(scene, k.haftTip, k.bell, k.pose.cs, options.flash);
  drawBell(scene, k.bell, k.bellDirection, options);
};

/** a round shield with a sun on it, on the left forearm */
export const drawShield = (scene, k) => {
  const forward = norm(
    add(mul(k.chestForward, 0.95), add(mul(k.chestRight, -0.5), [0, -0.1, 0]))
  );
  const right = norm(cross([0, 1, 0], forward));
  const up = norm(cross(forward, right));
  const { hand, elbow } = k.left;
  const center = add(add(hand, mul(sub(elbow, hand), 0.25)), mul(forward, 2.2));
  const radius = 9.2;
  const around = angle => add(mul(right, Math.cos(angle)), mul(up, Math.sin(angle)));
  const at = (angle, r, z) =>
    add(
      center,
      add(
        mul(forward, z),
        add(mul(right, Math.cos(angle) * r), mul(up, Math.sin(angle) * r))
      )
    );

  const columns = 40;
  const rows = 8;
  const vertices = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const angle = (i / columns) * TAU;
      const t = j / (rows - 1);
      vertices.push({
        p: at(angle, t * radius, 2.6 * (1 - t * t)),
        n: norm(add(forward, mul(around(angle), t * 1.1))),
        u: [i / columns, t]
      });
    }
  }
  surface(
    scene.buffer,
    vertices,
    columns,
    rows,
    PARTS.shield,
    ([turn, t], n) => {
      const light = lit(n[2] < 0 ? mul(n, -1) : n);
      const x = Math.cos(turn * TAU) * t;
      const y = Math.sin(turn * TAU) * t;
      const fromCenter = Math.abs(x) + Math.abs(y);
      if (fromCenter < 0.2) return ['eye', 1];
      if (fromCenter < 0.4) return ['gold', light + 0.05];
      if (t > 0.84) return ['gold', light - 0.1];
      const isOnRay = Math.abs(x) < 0.085 || Math.abs(y) < 0.085;
      if (isOnRay && t < 0.72) return ['gold', light - 0.05];
      return ['coat', light - 0.02 + (x + y < 0 ? 0.1 : -0.1)];
    },
    true
  );
  const angles = Array.from({ length: 37 }, (_, i) => (i / 36) * TAU);
  artLine(
    scene,
    angles.map(angle => at(angle, radius, 0)),
    i => add(around(angles[i]), mul(forward, 0.4)),
    { m: 'rim', tol: 1.6, light: -0.05 }
  );
};
