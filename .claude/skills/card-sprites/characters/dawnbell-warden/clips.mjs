import { breeze, keyframes } from '../../lib/animation.mjs';
import {
  burst,
  crescent,
  ring,
  shards,
  SMEAR,
  spark,
  SPARKS
} from '../../lib/effects.mjs';
import { DEG, hash, lerp, norm, TAU } from '../../lib/vectors.mjs';
import { drawBell } from './gear.mjs';
import { turnToDust } from './model.mjs';
import { readyPuppet } from './ready.mjs';
import { BASE, skeleton } from './skeleton.mjs';

// the ready pose with the bell at its own position, so that it can be moved freely
const READY = (() => {
  const [bx, by, bz] = skeleton(BASE).bell;
  return { ...BASE, bx, by, bz };
})();
const pose = changes => ({ ...READY, ...changes });

/**
 * Breathing and idle: the drawing itself, moved by whole pixels, one body part after the other
 */

const CALM_FRAMES = 12;
// the cloth keeps each of its drawings this long: smoother reads as 3D rather than pixel art
const CLOTH_HOLD = 3;

/** cloth that ripples from where it hangs (reach 0) to its tips (reach 1), and starts from its drawn position */
const ripple = (frame, reach, amount) => {
  const swing = (Math.floor(frame / CLOTH_HOLD) * CLOTH_HOLD) / CALM_FRAMES;
  const lag = reach * 1.8;
  return Math.round(amount * reach * (Math.sin(swing * TAU + lag) - Math.sin(lag)));
};
const reachOf = (from, to, at) => Math.min(1, Math.max(0, (at - from) / (to - from)));
const calmCloth = (frame, y) => ({
  C: x => [0, y + ripple(frame, reachOf(62, 46, x), 1.1)],
  P: (_, row) => [ripple(frame, reachOf(102, 111, row), 0.7), y]
});

const breathing = ({ settle }) => {
  const torso = [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0];
  const head = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
  const arm = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
  const shield = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0];
  const bell = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0];
  const clapper = [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0];
  const frames = Array.from({ length: CALM_FRAMES }, (_, frame) =>
    readyPuppet({
      ...calmCloth(frame, torso[frame]),
      T: [0, torso[frame]],
      H: [0, head[frame]],
      A: [0, arm[frame]],
      S: [0, shield[frame]],
      B: [0, bell[frame]],
      K: [clapper[frame], bell[frame]]
    })
  );
  // the clips made with the model start from the cloth at rest
  return { frames, cloth: settle(BASE, breeze(1, CALM_FRAMES), CALM_FRAMES * 4) };
};

const idle = () => {
  const torso = [0, 0, 0, 1, 1, 2, 2, 2, 1, 1, 0, 0];
  const head = [0, 0, 0, 0, 1, 1, 2, 2, 2, 1, 1, 0];
  const arm = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
  const shield = [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0];
  const shieldX = [0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0];
  const bellX = [0, 0, 0, 1, 1, 1, 0, 0, -1, -1, -1, 0];
  const clapper = [0, 0, 1, 1, 2, 2, 1, 0, -1, -2, -1, 0];
  // a glint on the tallest ray of the halo
  const glint = { 4: 1, 5: 2, 6: 2, 7: 1 };
  const frames = Array.from({ length: CALM_FRAMES }, (_, frame) => {
    const size = glint[frame];
    const glintStamp = {
      rows: SPARKS[size - 1],
      x: 72 - size,
      y: 67 + head[frame] - size
    };
    return readyPuppet(
      {
        ...calmCloth(frame, torso[frame]),
        T: [0, torso[frame]],
        H: [0, head[frame]],
        A: [0, arm[frame]],
        S: [shieldX[frame], shield[frame]],
        // the chain hangs still, the bell swings under it
        B: (_, y) => [y > 74 ? bellX[frame] : 0, arm[frame]],
        K: [bellX[frame] + clapper[frame], arm[frame]]
      },
      size ? [glintStamp] : []
    );
  });
  return { frames };
};

/**
 * Run
 */

const run = ({ animate }) => {
  const frames = 8;
  // a foot's position from under the pelvis: planted and dragged back, then kicked up and thrown forward
  const stride = phase => {
    const p = ((phase % 1) + 1) % 1;
    if (p < 0.42) {
      const t = p / 0.42;
      return [lerp(15, -16, t), t > 0.8 ? -(t - 0.8) * 10 : 0];
    }
    const t = (p - 0.42) / 0.58;
    return [
      -16 + 31 * (t * t * (3 - 2 * t)),
      -2 - Math.sin(Math.pow(t, 0.75) * Math.PI) * 10 + 2 * t * t
    ];
  };
  const poseAt = t => {
    const phase = t / frames;
    const [rightX, rightY] = stride(phase);
    const [leftX, leftY] = stride(phase + 0.5);
    const bob = Math.cos(phase * 2 * TAU + 0.6);
    const sway = Math.sin(phase * TAU);
    const px = 57;
    const py = 63 + bob * 2;
    return pose({
      ...{ px, py, nx: 11.5, ny: -12 },
      ...{ pyaw: 18 + sway * 12, cyaw: 56 - sway * 10, hyaw: 12 },
      ...{ rfx: 56 + rightX, rfy: 82 + rightY, rfz: 3 },
      ...{ lfx: 56 + leftX, lfy: 82 + leftY, lfz: -3 },
      ...{ rhx: -17, rhy: -1 + bob * 0.6, rhz: 7, rel: 0.6 },
      ...{ lhx: 17, lhy: 7 - bob * 0.5 + sway, lhz: 6, lel: 1 },
      // the bell streams behind
      aim: 1,
      bx: px - 31 + sway * 0.8,
      by: py - 13 + Math.cos(phase * 2 * TAU - 0.7) * 2.2,
      bz: 6,
      ca: 158 + Math.sin(phase * 2 * TAU - 0.9) * 5,
      ct: 14,
      cs: 1.5
    });
  };
  return animate(frames, poseAt, breeze(1, frames, -0.62, 0.2), {
    warmupLoops: 3
  });
};

/**
 * Hit
 */

const { bx: BELL_X, by: BELL_Y } = READY;

const hit = ({ animate }) => {
  const struck = pose({
    ...{ px: 45, py: 62.5, nx: -1.5, ny: -15, hx: -1.5, cyaw: 88 },
    ...{ lhx: 16, lhy: 1, bx: BELL_X - 9, by: BELL_Y + 1, ca: 104, cs: 1 }
  });
  const reeling = pose({
    ...{ px: 42, py: 64, nx: -4.5, ny: -14.5, hx: -2, hy: 1, cyaw: 96 },
    ...{ lhx: 16, lhy: -2, lfx: 62, bx: BELL_X - 13, by: BELL_Y + 2, ca: 118, cs: 0 }
  });
  const recovering = pose({ px: 48, nx: 2, bx: BELL_X - 2, ca: 88 });
  const poseAt = keyframes([
    [0, struck],
    [1, reeling, 'out'],
    [3, recovering]
  ]);
  return animate(3, poseAt, breeze(2, 14, 0.1, 0.1));
};

/**
 * Attack: coil, low sweep, two spins in the air, slam, toll
 * the damage lands when the clip ends, so each frame has to earn its place
 */

const windUp = pose({
  ...{ px: 49, py: 64, nx: 0, ny: -15, cyaw: 92, hyaw: 20, rfx: 34, lfx: 64 },
  ...{ rhx: -18, rhy: 1, rhz: 4, lhx: 16, lhy: -2 },
  ...{ aim: 0.7, bx: 22, by: 55, bz: 5, ca: 128, ct: 14 }
});
const coil = pose({
  ...{
    px: 46,
    py: 68.5,
    nx: -3,
    ny: -13.5,
    cyaw: 104,
    pyaw: 60,
    hyaw: 16,
    rfx: 30,
    lfx: 64
  },
  ...{ rhx: -17, rhy: 10, rhz: 5, lhx: 16, lhy: 1, lhz: 8 },
  ...{ aim: 1, bx: 16, by: 66, bz: 6, ca: 170, ct: 16 }
});
const sweep = pose({
  ...{ px: 58, py: 67, nx: 9, ny: -13, cyaw: 28, pyaw: 14, hyaw: 8, rfx: 31, lfx: 77 },
  ...{ rhx: 17, rhy: 4, rhz: 10, rel: 1, lhx: -12, lhy: 8, lhz: -9, lel: 0.3 },
  ...{ aim: 1, bx: 88, by: 58, bz: 12, ca: -14, ct: 18 }
});
// in the air, the bell circling the body at an angle and a height
const airborne = (spin, py, bellAngle, bellY) => {
  const cos = Math.cos(bellAngle * DEG);
  const sin = Math.sin(bellAngle * DEG);
  return pose({
    ...{ px: 55, py, spin, nx: 1, ny: -15, cam: 0.34, cyaw: 90, pyaw: 90, hyaw: 75 },
    ...{ rhx: -17, rhy: 1, rhz: 1, rel: 0.2, lhx: 15, lhy: 5, lhz: 4, lel: 0.6 },
    ...{ rfx: 50, rfy: py + 20, rfz: 2, lfx: 60, lfy: py + 15, lfz: -2 },
    ...{ aim: 1, bx: 55 + cos * 27, by: bellY + sin * 6, bz: sin * 20 },
    ...{ ca: cos >= 0 ? -4 : 184, ct: sin * 46 }
  });
};
const apex = pose({
  ...{ px: 50, py: 47, nx: -3.5, ny: -15, spin: 720, cyaw: 98, pyaw: 70, hyaw: 14 },
  ...{ rfx: 41, rfy: 66, lfx: 60, lfy: 60 },
  ...{ rhx: -11, rhy: -15, rhz: 4, rel: 0.2, lhx: 16, lhy: -3 },
  ...{ aim: 1, bx: 26, by: 11, bz: 4, ca: -142, ct: 22 }
});
const slam = pose({
  ...{
    px: 49,
    py: 71.5,
    nx: 12,
    ny: -11,
    spin: 720,
    cyaw: 42,
    pyaw: 22,
    hyaw: 10,
    hy: 1
  },
  ...{ rfx: 22, lfx: 69, rhx: 16, rhy: 8, rhz: 10, rel: 1 },
  ...{ lhx: -13, lhy: 4, lhz: -8, lel: 0.4 },
  ...{ aim: 1, bx: 86, by: 63.5, bz: 11, ca: 80, ct: 10 }
});
const lift = pose({
  ...{ px: 51, py: 67, nx: 7, ny: -14, spin: 720, cyaw: 62, pyaw: 36, rfx: 29, lfx: 69 },
  ...{ rhx: 9, rhy: -10, rhz: 9, rel: 0.6, lhx: 10, lhy: 10, lhz: 0 },
  ...{ aim: 1, bx: 73, by: 27, bz: 8, ca: -52, ct: 20 }
});
const swingBack = pose({
  ...{ px: 51, py: 62, nx: 1, ny: -15.5, spin: 720, rhx: -14, rhy: -14, rhz: 4 },
  ...{ aim: 1, bx: 24, by: 20, bz: 4, ca: -160, ct: 20 }
});
const settle = pose({
  ...{ spin: 720, py: READY.py + 1, bx: BELL_X - 3, by: BELL_Y + 3, ca: 98 }
});

const attackPose = keyframes(
  [
    [0, READY],
    [1, windUp],
    [2, coil],
    [4, { ...coil, px: 44.5, py: 69.3, bx: 14.5, by: 66.5 }],
    [5, sweep],
    [6, airborne(205, 58, 215, 42)],
    [7, airborne(400, 51, 20, 36)],
    [8, apex],
    [9, slam],
    [10, { ...slam, py: 72, by: 62.5, ca: 76, hy: 2 }],
    [11, { ...slam, by: 63.5, ca: 81 }],
    [12, { ...slam, ca: 79 }],
    [13, { ...slam, px: 49, py: 71, ca: 80 }],
    [14, lift],
    [15, swingBack],
    [16, settle],
    [18, { ...READY, spin: 720 }, 'smooth']
  ].map(([frame, key, easing = 'linear']) => [frame, key, easing])
);

const smear = options => scene => crescent(scene, options);
const SWEEP_SMEAR = {
  ...{ center: [53, 60], rx: 47, ry: 21, from: 196, to: 4, width: 20 },
  ...{ zFrom: -12, zTo: 10, id: 0 }
};
// goes around the body, in front of it then behind
const hoopSmear = (y, angle, state, id) => ({
  ...{ center: [55, y], rx: 45, ry: 15, from: angle - 200, to: angle - 14, width: 12 },
  ...{ tilt: 20, zFrom: 0, zTo: 0, state, id, pieces: 6, seed: id * 0.4 }
});
const RISE_SMEAR = {
  ...{ center: [53, 42], rx: 38, ry: 36, from: 40, to: -118, width: 9 },
  ...{ zFrom: -12, zTo: -12, id: 3, pieces: 6, taper: 0.8 }
};
const SLAM_SMEAR = {
  ...{ center: [48, 44], rx: 51, ry: 50, from: -205, to: 32, width: 27 },
  ...{ zFrom: -16, zTo: -6, id: 4, pieces: 9, seed: 0.1 }
};
const LIFT_SMEAR = {
  ...{ center: [50, 46], rx: 33, ry: 38, width: 7 },
  ...{ zFrom: -14, zTo: -14, id: 5, pieces: 5, seed: 0.3, taper: 0.9 }
};

// where the bell hits the ground
const IMPACT = [89, 80];

/** light drawn into the bell while she coils, from 0 to 1 */
const gather = progress => scene => {
  for (let i = 0; i < 9; i++) {
    const angle = i * 0.73 + 0.4;
    const radius = (19 + hash(i, 3) * 9) * (1 - progress) + 3;
    const x = 8 + Math.cos(angle) * radius;
    const y = 66 + Math.sin(angle) * radius * 0.8;
    if (y >= 82) continue;
    const mote = progress < 0.4 ? 'E' : i % 2 ? 'W' : 'WE';
    scene.stamps.push({ rows: [mote], x, y, z: 50 });
  }
};
const glint = size => scene => spark(scene, 4, 58, size);
const dustKick = age => scene =>
  shards(scene, 34, 81, 5, age, {
    ...{ from: -175, to: -120, minSpeed: 5, maxSpeed: 10, size: 1.7, seed: 9 }
  });
const debris = age => scene =>
  shards(scene, IMPACT[0], 78, 14, age, { minSpeed: 5, maxSpeed: 11, size: 3.6 });
/** stars thrown by the slam: [angle, distance, speed, size] */
const STARS = [
  [-52, 17, 9, 3],
  [-96, 24, 11, 3],
  [-128, 20, 13, 2],
  [-24, 16, 3, 2],
  [-74, 32, 9, 1]
];
const thrownStars = age => scene => {
  for (const [angle, distance, speed, startSize] of STARS) {
    const size = startSize - (age - 1);
    if (size <= 0) continue;
    const radius = distance + speed * Math.sqrt(age);
    const x = IMPACT[0] + Math.cos(angle * DEG) * radius;
    spark(scene, x, 72 + Math.sin(angle * DEG) * radius, size);
  }
};
/** a circle of sound around the bell. It drifts left as it grows, to stay on the canvas */
const toll = (drift, y, radius, width, color, options) => scene =>
  ring(scene, IMPACT[0] - drift, y, radius, radius, width, color, options);
const groundRing = (x, y, rx, ry, width, color, options) => scene =>
  ring(scene, x, y, rx, ry, width, color, options);
const spikes = (count, inner, outer, color, options) => scene =>
  burst(scene, ...IMPACT, count, inner, outer, color, options);

const { SHATTERING, COOLING, SHARDS } = SMEAR;
const attackEffects = {
  2: [gather(0.05)],
  3: [gather(0.45), glint(2)],
  4: [gather(0.8), glint(3)],
  5: [smear(SWEEP_SMEAR), dustKick(1)],
  6: [
    smear({ ...SWEEP_SMEAR, state: COOLING, back: 30 }),
    smear(hoopSmear(47, 215, 0, 1)),
    dustKick(2)
  ],
  7: [
    smear({ ...SWEEP_SMEAR, state: SHARDS, back: 40 }),
    smear(hoopSmear(41, 380, 0, 2)),
    smear({ ...hoopSmear(47, 215, SHARDS, 1), back: 6 }),
    groundRing(55, 82, 16, 4, 2, 'fxG', { gap: 0.3 })
  ],
  8: [
    smear({ ...hoopSmear(41, 380, COOLING, 2), back: 20 }),
    smear(RISE_SMEAR),
    groundRing(55, 82, 22, 5, 1.5, 'fxO', { gap: 0.45, seed: 1 })
  ],
  9: [
    smear(SLAM_SMEAR),
    smear({ ...RISE_SMEAR, state: SHARDS }),
    spikes(11, 8, 25, 'fxW', { seed: 2, from: -190, to: 10 }),
    groundRing(IMPACT[0] - 2, 81, 19, 4.5, 3, 'fxW', { z: 20 })
  ],
  10: [
    smear({ ...SLAM_SMEAR, state: SHATTERING }),
    toll(1, 70, 15, 3.2, 'fxW', { z: -5 }),
    toll(1, 70, 19.5, 3.6, 'fxC', { z: -6 }),
    spikes(9, 4, 17, 'fxE', { seed: 6, from: -185, to: 5, z: -8 }),
    thrownStars(1),
    debris(1)
  ],
  11: [
    smear({ ...SLAM_SMEAR, state: COOLING }),
    toll(4, 69, 25, 3.6, 'fxC', { z: -5, from: 200, to: 395 }),
    toll(3, 70, 17, 2.2, 'fxW', { z: -4 }),
    thrownStars(2),
    debris(2),
    groundRing(IMPACT[0] - 4, 81, 24, 4.5, 1.6, 'fxG', {
      gap: 0.3,
      z: 20,
      from: 0,
      to: 180
    })
  ],
  12: [
    smear({ ...SLAM_SMEAR, state: SHARDS }),
    thrownStars(3),
    toll(10, 67, 32, 3.2, 'fxU', { z: -5, from: 236, to: 392 }),
    toll(5, 69, 22, 2.6, 'fxC', { z: -4, from: 215, to: 395 }),
    debris(3)
  ],
  13: [
    toll(14, 65, 37, 2.6, 'fxI', {
      ...{ z: -5, from: 226, to: 392, gap: 0.3, arcs: 4, seed: 0.2 }
    }),
    toll(8, 68, 27, 2.4, 'fxU', {
      ...{ z: -4, from: 252, to: 392, gap: 0.18, arcs: 3, seed: 0.3 }
    }),
    debris(4)
  ],
  14: [
    smear({ ...LIFT_SMEAR, from: 62, to: -44 }),
    toll(11, 66, 33, 1.6, 'fxI', { z: -5, from: 280, to: 392, gap: 0.5, arcs: 4 }),
    debris(5)
  ],
  15: [smear({ ...LIFT_SMEAR, from: 0, to: -142, state: SHATTERING }), debris(6)],
  16: [smear({ ...LIFT_SMEAR, from: -20, to: -150, state: SHARDS })]
};
// the bell flashes just before the sweep and on the impact, and glows around them
const attackBell = {
  3: { isHot: true },
  4: { flash: 'fxW' },
  5: { isHot: true },
  8: { isHot: true },
  9: { flash: 'fxW' },
  10: { isHot: true },
  11: { isHot: true }
};
// the coat opens during the spins
const spinFlare = t => {
  if (t < 5.3) return 0;
  if (t < 6.2) return (t - 5.3) / 0.9;
  return t < 7.6 ? 1 : Math.max(0, 1 - (t - 7.6) / 1.6);
};

const attack = ({ animate }) => {
  const { frames } = animate(19, attackPose, breeze(2, 14), {
    settleFrom: 15.5,
    clothOptions: t => ({ flare: spinFlare(t) }),
    decorate: frame => ({ effects: attackEffects[frame], ...attackBell[frame] })
  });
  // it starts and ends on the drawing
  return { frames: [readyPuppet(), ...frames.slice(1, -1), readyPuppet()] };
};

/**
 * Death: she drops the bell and falls to her knees, it tolls once, both turn to dust
 */

const deathPose = (() => {
  const struck = pose({
    ...{ px: 45, py: 62.5, nx: -1.5, ny: -15, hx: -1.5, cyaw: 88 },
    ...{ lhx: 16, lhy: 1, bx: BELL_X - 8, by: BELL_Y + 2, ca: 104 }
  });
  const reeling = pose({
    ...{ px: 42, py: 64.5, nx: -5, ny: -14.5, hx: -2, hy: 1, cyaw: 96 },
    ...{ lhx: 15, lhy: -4, lfx: 62, bx: 15, by: 48, ca: 112 }
  });
  const kneeling = pose({
    ...{ px: 47, py: 74.5, nx: 4, ny: -14, cyaw: 66, hx: 1.5, hy: 2.5, rfx: 33, lfx: 62 },
    ...{ rhx: -11, rhy: 13, rhz: 7, lhx: 12, lhy: 13, lhz: 4 },
    ...{ ra: 80, bx: 19, by: 65, ca: 97, ct: 8 }
  });
  return keyframes([
    [0, struck],
    [1, reeling, 'linear'],
    [2, { ...reeling, px: 41.5, py: 65.5, by: 52 }, 'linear'],
    [5, kneeling, 'in']
  ]);
})();

/** motes rising from what turns to dust, from top to bottom as it goes */
const DUST = [
  ...Array.from({ length: 60 }, (_, i) => {
    const bornAt = 4.8 + (i / 60) * 6;
    return {
      bornAt,
      x: 30 + hash(i, 1) * 40,
      y: 36 + (bornAt - 4.8) * 7 + hash(i, 2) * 8,
      speedX: -0.5 - hash(i, 3) * 1.2,
      speedY: -1.6 - hash(i, 4) * 2.2,
      life: 3 + hash(i, 5) * 4,
      isBig: hash(i, 6) > 0.55
    };
  }),
  ...Array.from({ length: 26 }, (_, i) => {
    const bornAt = 10.6 + (i / 26) * 4.4;
    return {
      bornAt,
      x: 10 + hash(i, 11) * 17,
      y: 63 + (bornAt - 10.6) * 4.2 + hash(i, 12) * 4,
      speedX: -0.3 - hash(i, 13) * 0.9,
      speedY: -1.5 - hash(i, 14) * 2.2,
      life: 2.5 + hash(i, 15) * 3,
      isBig: hash(i, 16) > 0.5
    };
  })
];
const drawDust = ({ stamps }, frame) => {
  for (const { bornAt, x, y, speedX, speedY, life, isBig } of DUST) {
    const age = frame - bornAt;
    if (age < 0 || age > life) continue;
    const progress = age / life;
    const small = progress < 0.35 ? 'W' : progress < 0.65 ? 'E' : 'O';
    stamps.push({
      rows: isBig && progress < 0.45 ? ['WE', 'EG'] : [small],
      x: x + speedX * age,
      y: y + speedY * age - 0.1 * age * age,
      z: 40
    });
  }
};

const FALLING = 2;
const LANDED = 5;
/** the dropped bell falls upright, and wobbles once it lands */
const drawDroppedBell = (scene, frame) => {
  const fall = Math.min(1, (frame - FALLING) / (LANDED - FALLING));
  const wobble = [-9, 5, -3, 1][frame - LANDED] ?? 0;
  const angle = (frame < LANDED ? lerp(112, 92, fall) : 90 + wobble) * DEG;
  const y = frame < LANDED ? lerp(52, 65, fall * fall) : 65;
  const direction = norm([Math.cos(angle), Math.sin(angle), 0.12]);
  const isTolling = frame >= 7 && frame <= 10;
  drawBell(scene, [lerp(15, 18, fall), y, 8], direction, { isHot: isTolling });
};
const deathRings = {
  5: [groundRing(18, 82, 17, 4, 2, 'fxE', { z: -10 })],
  6: [
    groundRing(18, 82, 21, 4.5, 1.5, 'fxG', { z: -10, gap: 0.3 }),
    groundRing(18, 72, 17, 17, 2, 'fxC', { z: -14, from: 150, to: 390 })
  ],
  7: [groundRing(18, 70, 23, 23, 1.7, 'fxU', { z: -14, from: 180, to: 360, gap: 0.25 })],
  8: [groundRing(18, 69, 28, 28, 1.4, 'fxI', { z: -14, from: 190, to: 350, gap: 0.45 })]
};

const death = ({ animate }) =>
  animate(17, deathPose, breeze(2, 14, -0.1, 0.05), {
    decorate(frame, scene) {
      if (frame >= LANDED) {
        turnToDust(scene, {
          body: 24 + (frame - 4.4) * 7.2,
          bell: frame >= 11 ? 57 + (frame - 11) * 6 : null
        });
      }
      if (frame >= FALLING && frame < 16) drawDroppedBell(scene, frame);
      for (const drawRing of deathRings[frame] ?? []) drawRing(scene);
      drawDust(scene, frame);
      return {
        hasFlail: frame < FALLING,
        hasHead: frame < 10,
        hasShield: frame < 12,
        hasBody: frame < 13
      };
    }
  });

export const clips = { attack, breathing, death, hit, idle, run };
