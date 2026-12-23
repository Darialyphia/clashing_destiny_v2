import { artLine, dome, facet, plate } from '../../lib/parts.mjs';
import { ball, lit, loft, surface, tube } from '../../lib/renderer.mjs';
import { add, cross, dot, lerp, mul, norm, sub, TAU, vlerp } from '../../lib/vectors.mjs';

// how much darker the limbs on the far side are
const FAR_SHADE = 0.25;

// parts are numbers: the renderer draws a contour where two different parts overlap
const PARTS = {
  leftLeg: 1,
  rightLeg: 2,
  torso: 3,
  gorget: 4,
  mantle: 5,
  leftArm: 6,
  rightArm: 7,
  buckle: 12,
  // each pauldron takes three, from its lowest plate up
  rightPauldron: 15,
  leftPauldron: 18,
  halo: 26,
  kneePlates: 50
};
const TASSET_PARTS = { right: { lower: 13, upper: 22 }, left: { lower: 14, upper: 23 } };

const shaded =
  (material, shade = 0) =>
  (_, n) => [material, lit(n) - shade];

/** hand painted: the face is too small to come out of a 3D shape */
const HEAD_RIGHT = [
  '....UUUI.......',
  '...CUUUIIN.....',
  '..CUUUIIIWY....',
  '..CUUIIIYWYY...',
  '.CUUUIINYYWYT..',
  '.CUUIINNTYWTB..',
  '.CUUIINPBPWPDB.',
  '.CUIIINPTCWCDB.',
  '.UUIINNPYYWTTB.',
  '.UUIINPPTYWTB..',
  '..UIINPPDYWTB..',
  '..IIINNPPDYB...',
  '...INNPPPPD....',
  '....NNPPP......'
];
const HEADS = {
  right: HEAD_RIGHT,
  left: HEAD_RIGHT.map(row => [...row].reverse().join('')),
  front: [
    '.....UUUI......',
    '....CUWYIN.....',
    '...CUIWYINN....',
    '..CUIYWYTINN...',
    '..CUIYWYTINN...',
    '.CUIYYWYTTINP..',
    '.CUIPPWYPPINP..',
    '.CUICCWYCCINP..',
    '.UUITYWYTBNNP..',
    '.UIINYWYTDNPP..',
    '..IINTWTBNPP...',
    '..IINPTBPNPP...',
    '...INNPPPPP....',
    '....NNPPP......'
  ],
  back: [
    '.....UUUI......',
    '....CUUUIN.....',
    '...CUUUIIIN....',
    '..CUUUIIIINN...',
    '..CUUUIIIINN...',
    '.CUUUUIIIINNP..',
    '.CUUUIIIIINNP..',
    '.CUUUIIIIINNP..',
    '.UUUIIIIINNNP..',
    '.UUUIIIIINNPP..',
    '..UUIIIINNPP...',
    '..UIIIINNNPP...',
    '...IIINNNPP....',
    '....INNNP......'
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
  const rows = HEADS[view];
  const nudge = view === 'right' ? -0.4 : view === 'left' ? 0.4 : 0;
  stamps.push({
    rows,
    x: head[0] - rows[0].length / 2 + nudge,
    y: head[1] - 9 + head[2] * pose.cam,
    z: head[2] + 4,
    isHead: true
  });
};

/** dark thigh, gold greave with a white edged knee, long pointed sabaton */
const drawLeg = (scene, { hip, knee, foot }, forward, part, shade) => {
  const { buffer } = scene;
  const isNear = shade < 0.1;
  const calf = add(vlerp(knee, foot, 0.32), mul(forward, -0.8));
  tube(
    buffer,
    [hip, vlerp(hip, knee, 0.45), knee],
    [3.6, 3.4, 2.4],
    part,
    shaded('under', shade - 0.08)
  );
  tube(
    buffer,
    [knee, calf, vlerp(knee, foot, 0.74), foot],
    [2.3, 2.9, 1.8, 1.7],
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

  const down = norm(sub(foot, knee));
  const side = norm(cross(down, forward));
  const front = norm(cross(side, down));
  const drawBand = (t, radius, rise, m) => {
    const center = vlerp(knee, foot, t);
    const points = Array.from({ length: 11 }, (_, i) => {
      const angle = ((i - 5) / 5) * 1.7;
      const around = add(
        mul(front, Math.cos(angle) * radius),
        add(mul(side, Math.sin(angle) * radius), mul(down, -rise * Math.cos(angle)))
      );
      return add(center, around);
    });
    artLine(scene, points, add(front, [0, -0.6, 0]), { light: -shade, inside: true, m });
  };
  if (isNear) drawBand(0.3, 3, 2.6, 'trimD');
  drawBand(0.82, 2, 0.6, isNear ? 'rim' : 'rimD');
  if (!isNear) return;
  plate(
    scene,
    add(knee, mul(front, 0.2)),
    front,
    side,
    mul(down, -1),
    {
      ...{ angle: 75, topRadius: 1, hemRadius: 2.2, top: -1.8, hem: 1.2 },
      ...{ tip: 1, flick: 2, tol: 0.4 }
    },
    part + PARTS.kneePlates,
    shade
  );
};

/** dark sleeve, gold vambrace with an elbow spike, gauntlet */
const drawArm = (scene, { shoulder, elbow, hand }, part, shade) => {
  const { buffer } = scene;
  tube(
    buffer,
    [shoulder, vlerp(shoulder, elbow, 0.5), elbow],
    [2.8, 2.7, 2.2],
    part,
    shaded('under', shade - 0.1)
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

/** three overlapping domes with white edges, the top one rising into a fin */
const drawPauldron = (scene, k, { shoulder, elbow }, side, firstPart, shade) => {
  const armDirection = norm(sub(elbow, shoulder));
  const isRaised = armDirection[1] < 0;
  const out = norm(
    add(mul(k.chestRight, side * 0.95), mul(armDirection, isRaised ? 0.95 : 0.34))
  );
  const up = norm(sub(k.up, mul(out, dot(k.up, out))));
  const center = add(shoulder, add(mul(out, 0.2), mul(up, 0.8)));
  const tiers = [
    { below: 2.6, radius: 5.6, height: 5.6, from: 35, to: -40, tip: 3.2, shade: 0.03 },
    { below: 1, radius: 6.3, height: 5.8, from: 55, to: -16, tip: 3.2, shade: 0.05 },
    {
      below: 0,
      radius: 6,
      height: 6,
      from: 92,
      to: 8,
      tip: 2.6,
      shade: -0.03,
      hasGem: true
    }
  ];
  tiers.forEach((tier, i) =>
    dome(
      scene,
      add(center, mul(up, -tier.below)),
      out,
      k.chestForward,
      up,
      tier,
      firstPart + i,
      shade + tier.shade
    )
  );

  const at = (x, y) => add(center, add(mul(out, x), mul(up, y)));
  const [inner, outer, tip] = [at(1, 5.4), at(5.6, 2.6), at(9.5, 10.5)];
  const ridge = add(vlerp(inner, outer, 0.5), mul(k.chestForward, 1.6));
  const topNormal = norm(add(up, mul(k.chestForward, 0.6)));
  const sideNormal = norm(
    add(mul(out, 0.6), add(mul(k.chestForward, 0.6), mul(up, -0.3)))
  );
  const part = firstPart + 2;
  facet(scene, inner, ridge, tip, part, 'gold', lit(topNormal) - (shade - 0.1));
  facet(scene, ridge, outer, tip, part, 'gold', lit(sideNormal) - (shade + 0.12));
  artLine(scene, [inner, vlerp(inner, tip, 0.5), tip], topNormal, {
    m: shade > 0.1 ? 'rimD' : 'rim',
    light: -shade * 0.5
  });
};

// [height from the pelvis to the neck, half width, half depth]
const TORSO = [
  [-0.1, 4, 3.2],
  [0.1, 4.1, 3.3],
  [0.26, 3.4, 2.9],
  [0.42, 3.8, 3.2],
  [0.62, 5.8, 4.4],
  [0.8, 6.6, 4.4],
  [0.94, 4.6, 3.2],
  [1.06, 2.2, 2.1],
  [1.2, 1.8, 1.8]
];

/** the breastplate and the belt */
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
      const t = lerp(0, 8, along);
      const fromFront = Math.abs(((around - 0.25 + 1.5) % 1) - 0.5);
      if (t > 3.2 && t < 6.6)
        return ['gold', lit(n) - 0.04 + (fromFront < 0.03 ? 0.12 : 0)];
      if (t > 1.6 && t < 3.2) {
        return [(t * 2.4) % 1 < 0.45 ? 'goldD' : 'under', lit(n) + 0.05];
      }
      return ['under', lit(n) + 0.02];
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
  // the edges of the breastplate sweep down to a point
  for (const side of [-1, 1]) {
    const points = curve => curve.map(([t, degrees]) => on(t, degrees * side));
    artLine(
      scene,
      points([
        [0.44, 0],
        [0.52, 22],
        [0.62, 48],
        [0.72, 72]
      ]),
      add(k.chestForward, mul(k.chestRight, side * 0.5)),
      { inside: true, m: 'rim', light: -0.05 }
    );
    artLine(
      scene,
      points([
        [0.58, 4],
        [0.6, 24],
        [0.66, 44]
      ]),
      [0.5, 0.6, 0.2],
      { inside: true, m: 'trimD', light: -0.3 }
    );
  }
  for (const t of [0.08, 0.24]) {
    artLine(
      scene,
      Array.from({ length: 13 }, (_, i) => on(t, -105 + i * 17.5)),
      i => add(k.hipForward, [-(i - 6) * 0.05, -0.7, 0]),
      { inside: true, m: t < 0.1 ? 'trim' : 'rim' }
    );
  }
  ball(
    buffer,
    add(on(0.15, 0), mul(k.hipForward, 0.4)),
    [2.2, 2.4, 1.1],
    PARTS.buckle,
    shaded('gold', -0.1),
    k.hipRight,
    [0, 1, 0],
    k.hipForward
  );
  ball(
    buffer,
    add(on(0.15, 0), mul(k.hipForward, 1.5)),
    [1, 1, 0.6],
    PARTS.buckle,
    () => ['eye', 1]
  );
};

/** two plates over each hip */
const drawTassets = (scene, k) => {
  for (const [name, side] of [
    ['right', 1],
    ['left', -1]
  ]) {
    const shade = side * k.hipRight[2] < 0 ? FAR_SHADE : 0;
    const parts = TASSET_PARTS[name];
    const out = mul(k.hipRight, side);
    const lower = { angle: 52, topRadius: 4, hemRadius: 7.6, top: 0, hem: -6.5 };
    const upper = { angle: 50, topRadius: 3.8, hemRadius: 6.8, top: 0, hem: -4.2 };
    plate(
      scene,
      add(k.pelvis, [0, 1, 0]),
      out,
      k.hipForward,
      [0, -1, 0],
      { ...lower, drop: 3.4, tip: 0.8 },
      parts.lower,
      shade + 0.05
    );
    plate(
      scene,
      add(k.pelvis, [0, -1.8, 0]),
      out,
      k.hipForward,
      [0, -1, 0],
      { ...upper, drop: 2.4 },
      parts.upper,
      shade - 0.02
    );
  }
};

/** the high collar around the head */
const drawGorget = (scene, k) => {
  const columns = 21;
  const rows = 5;
  const angleAt = i => ((60 + (i / (columns - 1)) * 240) * Math.PI) / 180;
  const at = (i, j) => {
    const angle = angleAt(i);
    const fromBack = Math.abs((i / (columns - 1)) * 2 - 1) * 120;
    const height = 2.6 + 5.2 * Math.exp(-Math.pow((fromBack - 58) / 34, 2));
    const t = j / (rows - 1);
    return add(
      add(k.neck, mul(k.up, -0.6 + height * t)),
      add(
        mul(k.chestForward, Math.cos(angle) * (3.4 + 3.2 * t) - 0.6 * t),
        mul(k.chestRight, Math.sin(angle) * (3.8 + 3.8 * t))
      )
    );
  };
  const vertices = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const angle = angleAt(i);
      vertices.push({
        p: at(i, j),
        n: add(mul(k.chestForward, Math.cos(angle)), mul(k.chestRight, Math.sin(angle))),
        u: [i / (columns - 1), j / (rows - 1)]
      });
    }
  }
  surface(scene.buffer, vertices, columns, rows, PARTS.gorget, (_, n) =>
    n[2] > 0 ? ['gold', lit(n)] : ['under', lit(mul(n, -1)) - 0.2]
  );
  artLine(
    scene,
    Array.from({ length: columns }, (_, i) => at(i, rows - 1)),
    i =>
      add(
        mul(k.chestForward, Math.cos(angleAt(i)) * 0.6),
        add(mul(k.chestRight, Math.sin(angleAt(i)) * 0.6), [0, -0.8, 0])
      ),
    { tol: 1.8, m: 'rim' }
  );
};

/** the white mantle, pointed over the chest and the shoulders, with a gem */
const drawMantle = (scene, k) => {
  const columns = 28;
  const rows = 6;
  const at = (i, j) => {
    const angle = (i / columns) * TAU;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const t = j / (rows - 1);
    const point = 3.4 * Math.pow(Math.max(0, c), 4) + 1.2 * Math.pow(Math.abs(s), 6);
    const spread = Math.sqrt(t);
    return add(
      add(k.neck, mul(k.up, 0.6 - (2.6 + point) * t * t - 1.3 * t)),
      add(
        mul(k.chestForward, c * lerp(2.6, 5.4, spread)),
        mul(k.chestRight, s * lerp(2.8, 7.8, spread))
      )
    );
  };
  const vertices = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const angle = (i / columns) * TAU;
      const out = add(
        mul(k.chestForward, Math.cos(angle)),
        mul(k.chestRight, Math.sin(angle) * 0.8)
      );
      const t = j / (rows - 1);
      vertices.push({
        p: at(i, j),
        n: norm(add(out, mul(k.up, 1.1 - t * 0.9))),
        u: [i / columns, t]
      });
    }
  }
  surface(
    scene.buffer,
    vertices,
    columns,
    rows,
    PARTS.mantle,
    ([around, t], n) => {
      const isFold = (around * 14) % 2 < 0.7 && t > 0.45;
      return ['mantle', lit(n) - 0.06 + (isFold ? -0.18 : 0)];
    },
    true
  );
  artLine(
    scene,
    Array.from({ length: columns + 1 }, (_, i) => at(i % columns, rows - 1)),
    i => {
      const angle = (i / columns) * TAU;
      return add(
        mul(k.chestForward, Math.cos(angle)),
        add(mul(k.chestRight, Math.sin(angle)), [0, -0.4, 0])
      );
    },
    { m: 'trim', light: -0.1 }
  );
  ball(
    scene.buffer,
    add(at(0, 4), mul(k.chestForward, 0.6)),
    [1.3, 1.6, 0.8],
    PARTS.mantle,
    () => ['eye', 1]
  );
};

export const drawBody = (scene, k) => {
  const isLeftFootFar = k.left.foot[2] < k.right.foot[2];
  drawLeg(scene, k.left, k.hipForward, PARTS.leftLeg, isLeftFootFar ? FAR_SHADE : 0);
  drawLeg(scene, k.right, k.hipForward, PARTS.rightLeg, isLeftFootFar ? 0 : FAR_SHADE);

  drawTorso(scene, k);
  drawTassets(scene, k);
  drawGorget(scene, k);
  drawMantle(scene, k);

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
  surface(scene.buffer, vertices, segments, 2, PARTS.halo, shaded('gold', -0.06), true);

  const rays = 11;
  for (let i = 0; i < rays; i++) {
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
