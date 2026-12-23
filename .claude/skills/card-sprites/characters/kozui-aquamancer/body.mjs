import { artLine, sharpen } from '../../lib/parts.mjs';
import { ball, lit, loft, tube } from '../../lib/renderer.mjs';
import { getLocks } from './hair.mjs';
import { add, hash, lerp, mul, norm, sub, TAU, vlerp } from '../../lib/vectors.mjs';

// how much darker the limbs on the far side are
const FAR_SHADE = 0.2;
const NEAR_SHADE = -0.05;
// white is only for the lit edges of his suit, and its sharpest folds
const BRIGHTEST = 0.95;

// parts are numbers: the renderer draws a contour where two different parts overlap
const PARTS = { leftLeg: 1, rightLeg: 2, torso: 3, leftArm: 6, rightArm: 7, hair: 20 };

/** the folds of the suit: small patches that stay in place on it, like the ones of the drawing */
const fold = (around, along, seed) => {
  const [u, v] = [around * 5, along * 4.5 + 30];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const at = (a, b) => hash((((a % 5) + 5) % 5) + b * 13, seed);
  const [fu, fv] = [u - i, v - j];
  return lerp(lerp(at(i, j), at(i + 1, j), fu), lerp(at(i, j + 1), at(i + 1, j + 1), fu), fv) - 0.5;
};
/** mostly azure: cyan only on the folds and the lit side, indigo as soon as it turns away */
const shaded =
  (material, shade = 0, contrast = 1.5) =>
  ([around, along], n) => {
    const tone = 0.16 + sharpen(lit(n), contrast) * 0.6;
    return [material, Math.min(BRIGHTEST, tone + fold(around, along, 3) * 0.62 - shade)];
  };

/** hand painted, too small to come out of a 3D shape. '#' only shows over the body, the renderer does the rest */
const HEADS = {
  right: [
    '.....###.......',
    '....#xxx##.....',
    '..####xyxx#....',
    '.##xxxxxyxx##..',
    '#x###xyxyyxy#..',
    '.#xxyxxxsstz#..',
    '.#xxxyyzzztr#..',
    '..#xxzyyWezr...',
    '.##xyzzzysst...',
    '#xyyzz#zttr....',
    '#y####.........'
  ],
  gust: [
    '........#####....',
    '.#######xxxxx#...',
    '#xxxxyxxxyxyxx#..',
    '.##xyyxxyxxyxy#..',
    '#xxyxxyyxxxsstz#.',
    '..##xyyxyzzzztr#.',
    '##xxyyxzzyyWezr..',
    '#xyyzz##zzysst...',
    '.#zz##..#zttr....'
  ],
  front: [
    '....#####......',
    '..##xxxxx##....',
    '.#xxyxxyxxx#...',
    '.#xyxxyxxyxy#..',
    '.#xyyxyyxyxy#..',
    '#xxyzyzzyzxy#..',
    '#xyWesssWezy#..',
    '.#yzsssttzz#...',
    '..##ssttr##....',
    '....#ttr#......'
  ],
  back: [
    '....####.......',
    '..##xxxx##.....',
    '.#xxxyxxyy#....',
    '#xxyxxxyxxy#...',
    '#xyxxyxxyxyy#..',
    '.#xxyxxyxyyz#..',
    '#xxyxxyxyyz#...',
    '.#xyyxyyzyyz#..',
    '..#yzy#zyz##...',
    '...#z#.#z#.....'
  ],
  left: [
    '......###......',
    '....##xxx#.....',
    '...#xxyxxx##...',
    '..#xxyxxxxyy#..',
    '.#xyxxyxyyxxz#.',
    '.#zssxxxyyxz#..',
    '.#stzzzxxyyz#..',
    '..seWyyzyyz#...',
    '..ssyzzzyzz##..',
    '...stz#zzyyz#..',
    '........###z#..'
  ]
};

const getHeadView = ({ hyaw, gust }) => {
  const angle = ((hyaw % 360) + 360) % 360;
  if (angle < 62 || angle > 298) return gust > 0.5 ? 'gust' : 'right';
  if (angle < 118) return 'front';
  return angle < 242 ? 'left' : 'back';
};

/** his locks, loose at the back of his head: see hair.mjs */
const drawHair = ({ buffer }, k, cloth) => {
  getLocks(cloth, k).forEach((lock, i) => {
    const radii = lock.map((_, j) => lerp(2, 0.4, j / (lock.length - 1)));
    const strand = i % 2 ? 0.14 : -0.1;
    tube(
      buffer,
      lock,
      radii,
      PARTS.hair + i,
      ([, along], n) => ['hair', lit(n) * 0.8 + strand + 0.12 - along * 0.22],
      8
    );
  });
};

export const drawHead = (scene, k, cloth) => {
  const { head, pose } = k;
  const { stamps } = scene;
  drawHair(scene, k, cloth);
  const view = getHeadView(pose);
  const rows = HEADS[view];
  const stamp = {
    ...{ x: head[0], y: head[1] + head[2] * pose.cam },
    ...{ left: view === 'gust' ? -10 : -8, top: -6, z: head[2] }
  };
  const keep = isKept => rows.map(row => row.replace(/./g, c => (isKept(c) ? c : '.')));
  stamps.push({ ...stamp, rows: keep(c => c === '#'), inside: true });
  stamps.push({ ...stamp, rows: keep(c => c !== '#') });
};

/** a fitted leg down to a pointed foot */
const drawLeg = ({ buffer }, { hip, knee, ankle, toes }, part, shade) => {
  tube(
    buffer,
    [hip, vlerp(hip, knee, 0.45), knee],
    [3, 3.1, 2],
    part,
    shaded('suit', shade)
  );
  const calf = vlerp(knee, ankle, 0.35);
  tube(
    buffer,
    [knee, calf, vlerp(knee, ankle, 0.75), ankle],
    [2, 2.1, 1.5, 1.2],
    part,
    shaded('boot', shade + 0.05)
  );
  tube(
    buffer,
    [ankle, vlerp(ankle, toes, 0.5), toes],
    [1.3, 1.1, 0.6],
    part,
    shaded('boot', shade + 0.12),
    8
  );
};

const drawArm = ({ buffer }, { shoulder, elbow, hand }, part, shade, skin = 'suit') => {
  tube(
    buffer,
    [shoulder, vlerp(shoulder, elbow, 0.5), elbow],
    [2.1, 1.8, 1.5],
    part,
    shaded('suit', shade)
  );
  const wrist = vlerp(elbow, hand, 0.86);
  tube(buffer, [elbow, wrist], [1.6, 1.3], part, shaded('suit', shade + 0.02));
  ball(buffer, hand, [1.4, 1.4, 1.4], part, shaded(skin, shade));
};

// [how far between the pelvis and the neck, half width, half depth, how much of the arch it takes]
const TORSO = [
  [-0.12, 2.6, 2.4, 0],
  [0.05, 4.2, 3.2, 0],
  [0.25, 3.7, 2.9, 0.3],
  [0.42, 3.3, 2.7, 0.7],
  [0.68, 4.6, 3.3, 1],
  [0.88, 4.7, 3, 0.7],
  [1, 2.6, 2.2, 0.2],
  [1.14, 1.5, 1.5, 0]
];

const drawTorso = (scene, k) => {
  const at = t => vlerp(k.pelvis, k.neck, t);
  const { arch } = k.pose;
  const rightAt = t => norm(vlerp(k.hipRight, k.chestRight, Math.min(1, Math.max(0, t))));
  const forwardAt = t =>
    norm(vlerp(k.hipForward, k.chestForward, Math.min(1, Math.max(0, t))));
  const centerAt = (t, share) => add(at(t), mul(k.chestForward, arch * share));
  loft(
    scene.buffer,
    TORSO.map(([t, rx, rz, share]) => ({
      ...{ c: centerAt(t, share), ax: rightAt(t), az: forwardAt(t), rx, rz }
    })),
    PARTS.torso,
    ([around, along], n) => {
      const material = along > 0.8 ? 'scarf' : 'suit';
      return shaded(material, 0)([around, along * 1.6], n);
    }
  );

  // a point on the torso, at an angle from its front
  const on = (t, degrees) => {
    let i = 0;
    while (i < TORSO.length - 2 && TORSO[i + 1][0] < t) i++;
    const [from, to] = [TORSO[i], TORSO[i + 1]];
    const u = (t - from[0]) / (to[0] - from[0]);
    const angle = (degrees * Math.PI) / 180;
    const x = Math.sin(angle) * (lerp(from[1], to[1], u) + 0.3);
    const z = Math.cos(angle) * (lerp(from[2], to[2], u) + 0.3);
    return add(
      centerAt(t, lerp(from[3], to[3], u)),
      add(mul(rightAt(t), x), mul(forwardAt(t), z))
    );
  };
  const belt = Array.from({ length: 13 }, (_, i) => (i - 6) * 17.5);
  artLine(
    scene,
    belt.map(degrees => on(0.2 - degrees * 0.0012, degrees)),
    i => add(mul(rightAt(0.2), Math.sin((belt[i] * Math.PI) / 180)), [0, -0.5, 0]),
    { inside: true, m: 'sash', part: PARTS.torso, light: -0.05 }
  );
  // the end of the sash hangs on his left hip
  const knot = on(0.22, -32);
  const end = add(
    k.left.hip,
    add(mul(k.hipForward, 3.4), add(mul(k.hipRight, -2), [0, 3.4, 0]))
  );
  for (const shift of [0, 1]) {
    artLine(
      scene,
      [
        add(knot, [shift, 0, 1]),
        add(vlerp(knot, end, 0.5), [shift, -0.4, 1.2]),
        add(end, [shift, shift * -0.8, 1])
      ],
      add(k.hipForward, [-0.2, -0.3 + shift * 0.4, 0]),
      { inside: true, m: 'sash', light: -0.12 - shift * 0.22, tol: 4 }
    );
  }
  // the scarf crosses his chest
  artLine(
    scene,
    [on(0.92, -70), on(0.74, -30), on(0.6, 20), on(0.55, 60)],
    k.chestForward,
    { inside: true, m: 'scarf', part: PARTS.torso, light: -0.3 }
  );
};

export const drawBody = (scene, k) => {
  const depthOf = ({ hip, knee }) => hip[2] + knee[2];
  const isLeftFar = depthOf(k.left) < depthOf(k.right);
  drawLeg(scene, k.left, PARTS.leftLeg, isLeftFar ? FAR_SHADE : NEAR_SHADE);
  drawLeg(scene, k.right, PARTS.rightLeg, isLeftFar ? NEAR_SHADE : FAR_SHADE);
  drawTorso(scene, k);
  const isLeftArmFar = k.left.shoulder[2] < k.right.shoulder[2];
  // the sleeve of his bare hand is the dark one
  drawArm(scene, k.left, PARTS.leftArm, isLeftArmFar ? 0.3 : 0.2, 'hand');
  drawArm(scene, k.right, PARTS.rightArm, isLeftArmFar ? 0.08 : FAR_SHADE);
};
