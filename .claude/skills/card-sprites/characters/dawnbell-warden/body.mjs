import { CAPE_PART } from './garments.mjs';
import { artLine, dome, facet, sharpen } from '../../lib/parts.mjs';
import { ball, lit, loft, surface, tube } from '../../lib/renderer.mjs';
import { add, cross, dot, lerp, mul, norm, sub, TAU, vlerp } from '../../lib/vectors.mjs';

// how much darker the limbs on the far side are
const FAR_SHADE = 0.25;

// parts are numbers: the renderer draws a contour where two different parts overlap
const PARTS = {
  leftLeg: 1,
  rightLeg: 2,
  torso: 3,
  leftArm: 6,
  rightArm: 7,
  gem: 12,
  // each pauldron takes two, from its lowest plate up
  rightPauldron: 15,
  leftPauldron: 18,
  halo: 26
};

const shaded =
  (material, shade = 0) =>
  (_, n) => [material, lit(n) - shade];

/** hand painted: the face is too small to come out of a 3D shape. Lit from the left in every view */
const HEADS = {
  right: [
    '....IIII...',
    '...UUINNN..',
    '..UUUIIWYT.',
    '..UUIIYWYY.',
    '.UUUIIYYWYT',
    '.UUIINTYWTB',
    'WUUIINBTWTB',
    'WUIINNYYwBT',
    '.UIINPTYWTB',
    '.UIINPDYWTB',
    '.IIINNPDYB.',
    '..INNPPPD..',
    '..uNNPP....'
  ],
  front: [
    '...UIII....',
    '..UUIINN...',
    '.UUIWYINN..',
    '.UIYWYTNN..',
    'UUIYWYTINN.',
    'UIYYWYTTNN.',
    'UITYWYTBNN.',
    'UIYYwYTTNP.',
    'UITYWYTBNP.',
    'IINTWTBNPP.',
    '.INDTBDNP..',
    '.INNPPNPP..',
    '..NNPPPP...'
  ],
  left: [
    '...IIII....',
    '..NNIUUI...',
    '.YWIIUUII..',
    '.YYWIIUIIN.',
    'YYWYYIIIIN.',
    'YYWYTNIIIN.',
    'YTWTBNIIINN',
    'YTwYYNNIINN',
    'YTWYTPNIINN',
    'YTWYDPNIINP',
    '.TYDPPNNINP',
    '..DPPPPNNP.',
    '...PPPPNP..'
  ],
  back: [
    '...UUII....',
    '..UUUIIN...',
    '.UUUIIIN...',
    '.UUUIIINN..',
    'UUUUIIINN..',
    'UUUIIIINN..',
    'UUUIIIINNP.',
    'UUUIIIINNP.',
    'UUIIIINNNP.',
    'UUIIIINNPP.',
    '.UIIINNNP..',
    '.IIINNNPP..',
    '..INNNPP...'
  ]
};

const getHeadView = yaw => {
  const angle = ((yaw % 360) + 360) % 360;
  if (angle < 62 || angle > 335) return 'right';
  if (angle < 118) return 'front';
  return angle < 205 ? 'left' : 'back';
};

export const drawHead = ({ stamps }, { head, headYaw, pose }) => {
  const view = getHeadView(headYaw);
  stamps.push({
    rows: HEADS[view],
    x: head[0],
    y: head[1] + head[2] * pose.cam,
    left: -6,
    top: -8,
    z: head[2] + 4,
    // the cape never hides her mask
    over: view === 'back' ? null : CAPE_PART,
    isHead: true
  });
};

/** dark thigh, gold greave, long pointed sabaton */
const drawLeg = (scene, { hip, knee, foot }, forward, part, shade) => {
  const { buffer } = scene;
  const isNear = shade < 0.1;
  const calf = add(vlerp(knee, foot, 0.32), mul(forward, -0.8));
  tube(
    buffer,
    [hip, vlerp(hip, knee, 0.45), knee],
    [3.6, 3.4, 2.6],
    part,
    ([, along], n) => ['under', lit(n) - shade + lerp(0.35, 0, along)]
  );
  tube(
    buffer,
    [knee, calf, vlerp(knee, foot, 0.74), foot],
    [2.7, 2.9, 1.9, 1.7],
    part,
    shaded('gold', shade + 0.06)
  );
  const heel = add(foot, add(mul(forward, -1), [0, 0.1, 0]));
  const toe = add(foot, add(mul(forward, 6), [0, 1, 0]));
  tube(
    buffer,
    [heel, vlerp(foot, toe, 0.45), toe],
    [1.9, 1.6, 0.5],
    part,
    shaded('gold', shade + 0.17),
    8
  );

  // the edge of the sabaton around the ankle
  const down = norm(sub(foot, knee));
  const side = norm(cross(down, forward));
  const front = norm(cross(side, down));
  const ankle = vlerp(knee, foot, 0.84);
  const cuff = Array.from({ length: 11 }, (_, i) => {
    const angle = ((i - 5) / 5) * 1.7;
    return add(
      ankle,
      add(
        mul(front, Math.cos(angle) * 2),
        add(mul(side, Math.sin(angle) * 2), mul(down, -0.6 * Math.cos(angle)))
      )
    );
  });
  artLine(scene, cuff, i => add(mul(side, (i - 5) / 5), [0, -0.3, 0]), {
    ...{ light: -shade - 0.05, inside: true, m: isNear ? 'trim' : 'rimD' }
  });
};

/** dark sleeve, gold vambrace with an elbow spike, gauntlet */
const drawArm = (scene, { shoulder, elbow, hand }, part, shade) => {
  const { buffer } = scene;
  tube(
    buffer,
    [shoulder, vlerp(shoulder, elbow, 0.5), elbow],
    [2.8, 2.7, 2.2],
    part,
    shaded('under', shade + 0.1)
  );
  const along = norm(sub(hand, elbow));
  const sideX = norm(Math.abs(along[2]) < 0.95 ? cross(along, [0, 0, 1]) : [1, 0, 0]);
  const sideZ = norm(cross(sideX, along));
  const wrist = add(hand, mul(along, -1.4));
  tube(
    buffer,
    [add(elbow, mul(along, -0.6)), vlerp(elbow, wrist, 0.4), wrist],
    [3.4, 2.7, 2],
    part,
    shaded('gold', shade)
  );

  const drawCuff = (center, radius, m) => {
    const angles = Array.from({ length: 15 }, (_, i) => ((i - 7) / 7) * 1.7);
    artLine(
      scene,
      angles.map(a =>
        add(
          center,
          add(mul(sideX, Math.sin(a) * radius), mul(sideZ, Math.cos(a) * radius))
        )
      ),
      i =>
        add(
          mul(sideX, Math.sin(angles[i])),
          add(mul(sideZ, Math.cos(angles[i]) * 0.4), [0, -0.4, 0])
        ),
      { light: -shade, inside: true, tol: 1.6, m }
    );
  };
  drawCuff(add(elbow, mul(along, 0.2)), 3.6, shade > 0.1 ? 'rimD' : 'rim');
  drawCuff(vlerp(elbow, wrist, 0.75), 2.4, 'trimD');

  const out = norm(sub(elbow, vlerp(shoulder, hand, 0.5)));
  tube(
    buffer,
    [
      add(elbow, mul(out, 0.5)),
      add(elbow, mul(out, 3)),
      add(elbow, add(mul(out, 5.4), [0, -1.2, 0]))
    ],
    [2.3, 1.5, 0.3],
    part,
    shaded('gold', shade - 0.02),
    8
  );
  ball(buffer, hand, [2.2, 2.1, 2.1], part, shaded('gold', shade - 0.05));
};

/** two small overlapping domes over the shoulder, the upper one with a gem */
const drawPauldron = (scene, k, { shoulder, elbow }, side, firstPart, shade) => {
  const armDirection = norm(sub(elbow, shoulder));
  const isRaised = armDirection[1] < 0;
  const out = norm(
    add(mul(k.chestRight, side * 0.95), mul(armDirection, isRaised ? 0.95 : 0.5))
  );
  const up = norm(sub(k.up, mul(out, dot(k.up, out))));
  const center = add(shoulder, add(mul(out, 0.2), mul(up, 0.6)));
  const size = shade > 0.1 ? 0.85 : 1;
  const lower = { radius: 4.2 * size, height: 4.2 * size, from: 30, to: -38, tip: 2 };
  const upper = { radius: 4.4 * size, height: 4.3 * size, from: 92, to: 6, tip: 2 };
  dome(
    scene,
    add(center, mul(up, -1.3)),
    out,
    k.chestForward,
    up,
    { ...lower, rim: 'trimD' },
    firstPart,
    shade + 0.2
  );
  dome(
    scene,
    center,
    out,
    k.chestForward,
    up,
    { ...upper, rim: 'trimD', hasGem: shade < 0.1 },
    firstPart + 1,
    shade + 0.08
  );
};

// [height from the pelvis to the neck, half width, half depth]
const TORSO = [
  [-0.1, 3.9, 3.2],
  [0.1, 3.7, 3.1],
  [0.24, 3.1, 2.8],
  [0.4, 3.5, 3.1],
  [0.6, 6, 4.2],
  [0.8, 7.4, 4.4],
  [0.94, 4.8, 3.4],
  [1.06, 2.4, 2.2],
  [1.2, 1.8, 1.8]
];
// how far around from its front the cuirass goes, out of 0.5. The back is cloth
const CUIRASS_EDGE = 0.2;

/** the cuirass and its gem, the belt under it */
const drawTorso = (scene, k) => {
  const { buffer } = scene;
  const at = t => vlerp(k.pelvis, k.neck, t);
  const rightAt = t => norm(vlerp(k.hipRight, k.chestRight, Math.max(0, t)));
  const forwardAt = t => norm(vlerp(k.hipForward, k.chestForward, Math.max(0, t)));
  loft(
    buffer,
    TORSO.map(([t, rx, rz]) => ({ c: at(t), ax: rightAt(t), az: forwardAt(t), rx, rz })),
    PARTS.torso,
    ([around, along], n) => {
      const isBelowBelt = along * 8 < 1.2;
      const fromFront = Math.abs(((around - 0.25 + 1.5) % 1) - 0.5);
      if (isBelowBelt || fromFront > CUIRASS_EDGE) return ['vest', lit(n) - 0.08];
      return ['gold', sharpen(lit(n), 1.3) - 0.02];
    }
  );

  // a point on the torso, at an angle from its front
  const on = (t, degrees) => {
    let i = 0;
    while (i < TORSO.length - 2 && TORSO[i + 1][0] < t) i++;
    const [[fromT, fromX, fromZ], [toT, toX, toZ]] = [TORSO[i], TORSO[i + 1]];
    const u = (t - fromT) / (toT - fromT);
    const angle = (degrees * Math.PI) / 180;
    const x = Math.sin(angle) * (lerp(fromX, toX, u) + 0.35);
    const z = Math.cos(angle) * (lerp(fromZ, toZ, u) + 0.35);
    return add(at(t), add(mul(rightAt(t), x), mul(forwardAt(t), z)));
  };
  // the light catches the lower edge of the chest
  for (const side of [-1, 1]) {
    artLine(
      scene,
      [
        [0.5, 0],
        [0.52, 24],
        [0.6, 50],
        [0.7, 74]
      ].map(([t, degrees]) => on(t, degrees * side)),
      add(k.chestForward, mul(k.chestRight, side * 0.9)),
      { inside: true, m: 'rimT', light: -0.02 }
    );
  }
  artLine(
    scene,
    Array.from({ length: 13 }, (_, i) => on(0.2, -105 + i * 17.5)),
    i => add(mul(rightAt(0.2), Math.sin(((i - 6) * 17.5 * Math.PI) / 180)), [0, -0.5, 0]),
    { inside: true, m: 'rim', light: 0.12 }
  );
  ball(
    buffer,
    add(on(0.66, 4), mul(k.chestForward, 0.3)),
    [1.2, 1.5, 0.8],
    PARTS.gem,
    (_, n) => ['rune', lit(n) + 0.05]
  );
};

export const drawBody = (scene, k) => {
  const isLeftFootFar = k.left.foot[2] < k.right.foot[2];
  drawLeg(scene, k.left, k.hipForward, PARTS.leftLeg, isLeftFootFar ? FAR_SHADE : 0);
  drawLeg(scene, k.right, k.hipForward, PARTS.rightLeg, isLeftFootFar ? 0 : FAR_SHADE);

  drawTorso(scene, k);

  const isLeftArmFar = k.left.shoulder[2] < k.right.shoulder[2];
  const leftShade = isLeftArmFar ? FAR_SHADE : 0;
  const rightShade = isLeftArmFar ? 0 : FAR_SHADE;
  drawArm(scene, k.left, PARTS.leftArm, leftShade);
  drawArm(scene, k.right, PARTS.rightArm, rightShade);
  drawPauldron(scene, k, k.right, 1, PARTS.rightPauldron, rightShade);
  drawPauldron(scene, k, k.left, -1, PARTS.leftPauldron, leftShade);
};

/** the crown of sun rays behind the hood */
export const drawHalo = (scene, k) => {
  const yaw = ((k.pose.spin + 64) * Math.PI) / 180;
  const forward = [Math.cos(yaw), 0, Math.sin(yaw)];
  const right = norm([-Math.sin(yaw), 0, Math.cos(yaw)]);
  const up = [0, -1, 0];
  const center = add(add(k.head, [-1.4, -1.8, 0]), mul(k.chestForward, -3.4));
  center[2] = k.head[2] - 5;
  const at = (angle, radius) =>
    add(
      center,
      add(mul(right, Math.cos(angle) * radius), mul(up, Math.sin(angle) * radius))
    );

  const radius = 9.6;
  const segments = 36;
  const vertices = [];
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * TAU;
      const out = add(mul(right, Math.cos(angle) * 0.7), mul(up, Math.sin(angle) * 0.7));
      vertices.push({
        p: at(angle, radius + (j ? 0.8 : -0.8)),
        n: norm(add(mul(forward, 0.6), out)),
        u: [i / segments, j]
      });
    }
  }
  const shadeRing = (_, n) => ['gold', lit(n) + 0.06 - Math.max(0, n[0]) * 0.18];
  surface(scene.buffer, vertices, segments, 2, PARTS.halo, shadeRing, true);

  // none low on either side, where they would tangle with the arms
  const rays = 11;
  for (let i = 2; i < rays - 3; i++) {
    const angle = lerp(-0.12, 1.12, i / (rays - 1)) * Math.PI;
    const isLong = i % 2 === 1;
    const width = isLong ? 0.15 : 0.1;
    const middle = at(angle, radius + 0.4);
    const tip = at(angle, radius + (isLong ? 7.2 : 3));
    // two sides, lit from the left
    const sides = [
      [at(angle - width, radius + 0.6), middle, 0.8 - (i / rays) * 0.35],
      [middle, at(angle + width, radius + 0.6), 0.5 - (i / rays) * 0.3]
    ];
    for (const [a, b, tone] of sides) {
      facet(scene, a, b, tip, PARTS.halo, 'gold', tone);
    }
  }
};
