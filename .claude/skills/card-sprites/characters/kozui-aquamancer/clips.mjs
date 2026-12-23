import { breeze, keyframes } from '../../lib/animation.mjs';
import { HEIGHT, WIDTH } from '../../lib/renderer.mjs';
import { DEG, hash, lerp, TAU } from '../../lib/vectors.mjs';
import { ready } from './ready.mjs';
import { BASE, skeleton } from './skeleton.mjs';
import {
  along,
  arc,
  createWater,
  drop,
  immerse,
  READY_SHADE,
  READY_STREAM,
  ripple,
  splash,
  spray,
  stream,
  swell
} from './stream.mjs';

const pose = changes => ({ ...BASE, ...changes });
// the water spreads on the ground, just under his feet
const LOWEST_ROW = 117;

/** the clips made with the model: poseAt gives his pose, waterAt draws the water of a frame around his skeleton */
const render = (
  { animate },
  count,
  poseAt,
  waterAt,
  { bodyAt = body => body, wind = breeze(3, count, -0.25, 0.3), warmupLoops = 0 } = {}
) =>
  animate(count, poseAt, wind, { warmupLoops }).frames.map((body, frame) => {
    const water = createWater();
    waterAt(water, frame, skeleton(poseAt(frame)));
    for (const layer of [water.back, water.front]) layer.fill('.', LOWEST_ROW * WIDTH);
    return immerse(bodyAt(body, frame), water);
  });

/**
 * Breathing and idle: the drawing itself. His body moves by whole pixels, one part after the other,
 * and the pixels of the stream travel along it
 */

const CALM_FRAMES = 12;
// the stream keeps each of its drawings this long: smoother reads as 3D rather than pixel art
const WATER_HOLD = 2;
const flowAt = frame => (Math.floor(frame / WATER_HOLD) * WATER_HOLD) / CALM_FRAMES;
const calmFrames = drawFrame =>
  Array.from({ length: CALM_FRAMES }, (_, i) => drawFrame(i));

const breathing = ({ settle }) => {
  const torso = [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0];
  const head = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
  const raised = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
  const lowered = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0];
  const frames = calmFrames(frame =>
    ready({
      shifts: {
        T: [0, torso[frame]],
        H: [0, head[frame]],
        A: [0, raised[frame]],
        B: [0, lowered[frame]]
      },
      flow: flowAt(frame),
      water: { travel: 12, sway: 0.8 },
      drops: [
        [0, 0, 1, 1, 1, 2, 2, 2, 1, 1, 1, 0][frame],
        [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0][frame]
      ]
    })
  );
  return { frames, cloth: settle(BASE, breeze(1, CALM_FRAMES), 2) };
};

const idle = () => {
  const torso = [0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0];
  const head = [0, 0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0];
  const raised = [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0];
  const lowered = [0, 0, 0, 1, 1, 2, 2, 2, 1, 1, 0, 0];
  const loweredX = [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0];
  // drops leave his lowered hand one after the other, and rise to the raised one
  const juggle = frame => water => {
    for (let i = 0; i < 3; i++) {
      const t = (frame - i * 1.8) / 7.5;
      if (t <= 0 || t >= 1) continue;
      const x = 75 + Math.sin(t * Math.PI) * 5 - t * 9;
      const y = lerp(82, 60, Math.pow(t, 0.8));
      drop(water, x, y, 1.6 + Math.sin(t * Math.PI) * (2.4 - i * 0.6), {
        isFront: false
      });
    }
  };
  const frames = calmFrames(frame =>
    ready({
      shifts: {
        T: [0, torso[frame]],
        H: [0, head[frame]],
        A: [0, raised[frame]],
        B: [loweredX[frame], lowered[frame]]
      },
      flow: flowAt(frame),
      water: { travel: 18, sway: 1.2 },
      drops: [
        [0, 1, 1, 2, 3, 3, 4, 3, 3, 2, 1, 0][frame],
        [0, 0, 1, 2, 2, 3, 3, 2, 2, 1, 0, 0][frame]
      ],
      extra: juggle(frame)
    })
  );
  return { frames };
};

/**
 * Run: he surfs on a wave of his own, its crest curling in front of him
 */

const RUN_FRAMES = 8;
const run = animator => {
  const poseAt = frame => {
    const phase = (frame / RUN_FRAMES) * TAU;
    const bob = Math.round(Math.sin(phase) * 1.4);
    return pose({
      ...{ px: 62, py: 92.5 + bob, nx: 6, ny: -8.5, hx: 6.5, hy: 1, gust: 1 },
      ...{ cyaw: 62, pyaw: 45, rk: 25, lk: 15 },
      ...{ rhx: -12, rhy: -3 + bob * 0.6, rhz: -3, rel: 0.3 },
      ...{ lhx: 12, lhy: -1 - bob * 0.6, lhz: 4, lel: 0.8 },
      ...{ rfx: 47, rfy: 108 + bob, rfz: -3, ra: -128 },
      ...{ lfx: 76, lfy: 107 + bob, lfz: 3, la: -166 }
    });
  };
  const waterAt = (water, frame, k) => {
    const flow = frame / RUN_FRAMES;
    const phase = flow * TAU;
    const swing = (x, amount) => Math.sin(phase + x * 0.12) * amount;
    const [handX, handY] = k.right.hand;
    // what his back hand drags behind him
    stream(
      water,
      [
        [handX + 1, handY, -9, 1.2],
        [handX - 6, handY - 2 + swing(0, 1.2), -9, 2.2],
        [handX - 13, handY + 2 + swing(-8, 2.4), -9, 3],
        [handX - 21, handY + 1 + swing(-16, 3.2), -9, 2.6],
        [handX - 28, handY - 3 + swing(-24, 3.6), -9, 1.4],
        [handX - 33, handY - 4 + swing(-30, 3.6), -9, 0.4]
      ],
      { flow: flow * 2, seed: 7, shade: t => 0.35 - t * 0.3 }
    );
    // the far side of the wave, then the wave he stands on
    stream(
      water,
      [
        [24, 106 + swing(24, 1), -9, 1],
        [40, 107 + swing(40, 1), -9, 3],
        [60, 107 + swing(60, 1), -9, 4],
        [80, 104, -9, 4],
        [90, 97, -9, 2]
      ],
      { flow: flow * 2, seed: 4, shade: 0.75, glints: 0 }
    );
    stream(
      water,
      [
        [15, 111 + swing(15, 1.2), 9, 0.4],
        [26, 111.5, 9, 1.6],
        [40, 111, 9, 2.8],
        [58, 111, 9, 3.4],
        [74, 110, 9, 4.2],
        [86, 106, 9, 4.8],
        [93, 98 + swing(0, 0.8), 9, 4],
        [92, 90.5 + swing(4, 1), 9, 2.8],
        [86, 89 + swing(8, 1), 9, 1.8],
        [83.5, 92.5 + swing(8, 1.2), 9, 0.6]
      ],
      {
        ...{ flow: flow * 2, seed: 9, ripple: 1 },
        ...{
          shade: t => (t < 0.5 ? 0.35 : 0.1),
          foam: t => (t > 0.72 ? (t - 0.72) * 3 : 0)
        }
      }
    );
    // the foam it leaves behind, each drop on its own loop
    for (let i = 0; i < 9; i++) {
      const age = (((frame + i * 0.9) % RUN_FRAMES) + RUN_FRAMES) % RUN_FRAMES;
      const isCrest = i % 3 === 0;
      const x = isCrest ? 88 + age * 1.4 - i : 40 - age * 3.6 - hash(i, 3) * 6;
      const y = isCrest
        ? 89 - age * 3 + age * age * 0.4
        : 108 - age * (2 + hash(i, 5) * 2) + age * age * 0.42;
      drop(water, x, y, (isCrest ? 3.2 : 4) * (1 - age / RUN_FRAMES), {
        isDim: age > 5
      });
    }
  };
  return { frames: render(animator, RUN_FRAMES, poseAt, waterAt, { warmupLoops: 2 }) };
};

/**
 * Hit: the blow breaks his control, the stream bursts then comes back to his hands
 */

const struck = pose({
  ...{ px: 63, py: 90, nx: -6.5, ny: -7.5, hx: -1, hy: 1, cyaw: 78 },
  ...{ rhx: 5, rhy: -10, lhx: 12, lhy: 1, rfx: 70, rfy: 101 }
});
const reeling = pose({
  ...{ px: 61, py: 92, nx: -8, ny: -6.5, hx: -1, hy: 2.5, cyaw: 70, gust: 0 },
  ...{ rhx: 9, rhy: -7, lhx: 12, lhy: -2, rfx: 73, rfy: 105, ra: 190, lfx: 60 }
});
/** the ready stream, with every point moved */
const shaken = move => READY_STREAM.map(([x, y, z, w], i) => move(x, y, z, w, i));

const hit = animator => {
  const poseAt = keyframes([
    [0, struck],
    [1, reeling, 'linear'],
    [2, pose({ px: 65, py: 89.5, nx: -4.5, hy: 0.5 })]
  ]);
  const push = [3, 6, 2];
  const waterAt = (water, frame) => {
    const amount = push[frame];
    const path = shaken((x, y, z, w, i) => [
      x + (x - 63) * 0.025 * amount - amount * 0.5,
      y + (y - 86) * 0.02 * amount + Math.sin(i * 1.9 + frame) * amount * 0.35,
      z,
      w * (1 - amount * 0.035)
    ]);
    stream(water, path, {
      ...{ shade: along(READY_SHADE), seed: 3, flow: frame * 0.3 },
      ...{ torn: [0.2, 0.42, 0.12][frame], foam: [0.75, 0.3, 0][frame] }
    });
    spray(water, 66, 82, 12, frame + 1, {
      from: -200,
      to: 20,
      slow: 4,
      fast: 9,
      life: 4,
      seed: 8
    });
  };
  return { frames: render(animator, 3, poseAt, waterAt) };
};

/**
 * Attack: he gathers the stream behind him, leaps with it spinning around him, and brings it down as a wave
 * the damage lands when the clip ends, so each frame has to earn its place
 */

const windUp = pose({
  ...{ px: 64, py: 92, nx: -4.5, ny: -8.5, cyaw: 118, pyaw: 105 },
  ...{ rhx: -13, rhy: 2, rhz: 5, lhx: -7, lhy: 8, lhz: 6 },
  ...{ rfx: 56, rfy: 113, rfz: 2, ra: -50, rk: 150, lfx: 68, la: -110 }
});
const coil = pose({
  ...{
    px: 62.5,
    py: 100,
    nx: -2.5,
    ny: -9,
    cyaw: 128,
    pyaw: 110,
    hx: 0.5,
    hy: 0.5
  },
  ...{ rhx: -12, rhy: 7, rhz: 3, rel: 0.2, lhx: -9, lhy: 12, lhz: 7, lel: 1 },
  ...{
    rfx: 48,
    rfy: 114.5,
    rfz: 3,
    ra: -28,
    rk: 165,
    lfx: 80,
    lfz: -2,
    la: -152,
    lk: 15
  }
});
// lower still, folded over the ball: then stretched from his toes to his hands as he takes off
const squat = pose({
  ...{ px: 61, py: 104.5, nx: -5.5, ny: -7, cyaw: 125, pyaw: 105, hx: 0, hy: 1.5 },
  ...{ rhx: -11, rhy: 9, rhz: 4, rel: 0.2, lhx: -8, lhy: 12, lhz: 7, lel: 1 },
  ...{ rfx: 48, rfy: 114.5, rfz: 3, ra: -28, rk: 165, lfx: 78, lfz: -2, la: -152, lk: 15 }
});
const takeOff = pose({
  ...{ px: 63.5, py: 91, nx: 1.5, ny: -10, cyaw: 70, pyaw: 60, hx: 3.5, hy: -1 },
  ...{ rhx: -9, rhy: 7, rhz: 3, lhx: 8, lhy: -9.5, lhz: 2, lel: 0.2 },
  ...{ rfx: 53, rfy: 114.5, ra: -62, rk: 20, lfx: 69, lfy: 107, la: -105, lk: 5 }
});
const spinBack = pose({
  ...{
    px: 66,
    py: 84,
    nx: 0.5,
    ny: -9.5,
    cyaw: 280,
    pyaw: 270,
    hyaw: 270,
    hx: 5.5,
    hy: -0.5
  },
  ...{ rhx: 11, rhy: -3, rhz: -2, lhx: -11, lhy: 1, lhz: 2 },
  ...{
    rfx: 71,
    rfy: 106,
    ra: -100,
    rk: 300,
    lfx: 60,
    lfy: 101,
    la: -60,
    lk: 240
  }
});
const spinFront = pose({
  ...{ px: 67, py: 78, nx: -0.5, ny: -9.5, cyaw: 90, pyaw: 90, hx: 3, hy: 0 },
  ...{ rhx: -11, rhy: -4, rhz: 2, lhx: 10.5, lhy: -5, lhz: 2 },
  ...{
    rfx: 62,
    rfy: 95,
    ra: -110,
    rk: 140,
    lfx: 69,
    lfy: 101,
    la: -85,
    lk: 60
  }
});
const apex = pose({
  ...{ px: 65, py: 77, nx: -2.5, ny: -9.3, cyaw: 88, pyaw: 60, hx: 1.5 },
  ...{ rhx: -8, rhy: -10, rhz: 2, lhx: 1, lhy: -12.8, lhz: -2, lel: 0 },
  ...{ rfx: 53, rfy: 98, ra: -42, rk: 20, lfx: 74, lfy: 94, la: -100, lk: 5 }
});
const strike = pose({
  ...{
    px: 71,
    py: 99.5,
    nx: 8,
    ny: -6.5,
    cyaw: 48,
    pyaw: 30,
    hx: 7,
    hy: 1,
    gust: 1
  },
  ...{
    rhx: 13,
    rhy: 2.5,
    rhz: 5,
    rel: 0.7,
    lhx: 12,
    lhy: -3,
    lhz: -2,
    lel: 0.2
  },
  ...{
    rfx: 48,
    rfy: 114.5,
    rfz: -2,
    ra: -132,
    rk: 5,
    lfx: 91,
    lfz: 2,
    la: -164,
    lk: 0
  }
});
const recover = pose({
  ...{
    px: 69,
    py: 95,
    nx: 3,
    ny: -9,
    cyaw: 70,
    pyaw: 55,
    hx: 4,
    hy: 0,
    gust: 0
  },
  ...{ rhx: 8, rhy: -9, rhz: 5, lhx: 12, lhy: 3 },
  ...{ rfx: 56, rfy: 114.5, ra: -118, rk: 20, lfx: 76, la: -140 }
});
const drawBack = pose({
  ...{ px: 67, py: 90, nx: -1.5, ny: -9, cyaw: 90, hx: 1, rhx: 3, rhy: -12 },
  ...{ rfx: 57, rfy: 108, ra: -62, rk: 150, lfx: 63, la: -80 }
});

const attackPose = keyframes([
  [0, BASE],
  [1, windUp, 'linear'],
  [2, coil, 'linear'],
  [4, { ...coil, px: 61.5, py: 100.8, lhx: -9.6 }, 'linear'],
  [5, squat, 'linear'],
  [6, { ...squat, py: 105.5, hy: 2 }, 'linear'],
  [7, takeOff, 'linear'],
  [8, spinBack, 'linear'],
  [9, spinFront, 'linear'],
  [10, apex, 'linear'],
  [11, strike, 'linear'],
  [12, { ...strike, px: 72, py: 100.5, hy: 2 }, 'linear'],
  [15, { ...strike, px: 71.5, py: 100 }, 'linear'],
  [16, recover, 'linear'],
  [17, drawBack, 'linear'],
  [19, BASE, 'smooth']
]);

// where he gathers the water, and where the wave lands
const ORB = [43, 97];
const SQUAT_ORB = [40, 104];
const IMPACT = 106;

/** the water spinning into a ball between his hands: progress from 0, wide and loose, to 1 */
const gather = (water, frame, progress, center = ORB) => {
  const radius = lerp(17, 7.5, progress);
  for (let i = 0; i < 3; i++) {
    const start = i * 120 + frame * 95;
    stream(
      water,
      Array.from({ length: 9 }, (_, n) => {
        const t = n / 8;
        const angle = (start + t * 210) * DEG;
        const r = radius * lerp(1.15, 0.25, t);
        const x = center[0] + Math.cos(angle) * r;
        // never across his face
        const depth = i === 1 && x < 51 ? 9 : -9;
        return [x, center[1] + Math.sin(angle) * r * 0.85, depth, lerp(0.6, 3.2, t)];
      }),
      {
        flow: frame * 0.4,
        seed: i + 2,
        foam: t => (progress - 0.4) * t,
        shade: i === 2 ? 0.45 : 0.1
      }
    );
  }
};
/** the ball itself, white hot just before he leaps */
const orb = (water, frame, radius, foam, center = ORB) =>
  stream(
    water,
    [
      [center[0] - 1, center[1], 9, radius],
      [center[0], center[1], 9, radius],
      [center[0] + 1, center[1], 9, radius]
    ],
    {
      ...{ flow: frame * 0.3, seed: 6, foam, ripple: 0.9 }
    }
  );

const hoop = (
  water,
  y,
  angle,
  { torn = 0, foam = 0.5, seed = 1, width = 5, length = 290, rx = 32 } = {}
) =>
  stream(
    water,
    arc({
      center: [66, y],
      rx,
      ry: 9,
      from: angle - length,
      to: angle,
      around: true,
      width: swell(width, 0.8)
    }),
    {
      torn,
      seed,
      varied: true,
      foam: t => foam * t * t,
      shade: t => 0.3 - t * 0.3,
      flow: 0.2 * seed
    }
  );

const WAVE = { center: [66, 78], rx: 43, ry: 45, from: -205, to: 48 };
/** the wave over his head: state 0 is solid, then it breaks a bit more on each frame */
const wave = (water, state) => {
  const look = [
    { width: 12, torn: 0, foam: 1 },
    { width: 9.5, torn: 0.3, foam: 0.75 },
    { width: 7, torn: 0.5, foam: 0.35 },
    { width: 5, torn: 0.64, foam: 0 }
  ][state];
  const path = arc({
    ...WAVE,
    ry: WAVE.ry - state,
    rx: WAVE.rx + state,
    width: swell(look.width, 0.74, 0.5)
  });
  // it comes down a little as it breaks
  stream(
    water,
    path.map(([x, y, z, w]) => [x, y + state * state * 1.2, z, w]),
    {
      ...{
        seed: 5,
        flow: state * 0.25,
        ripple: 1.6,
        varied: true,
        torn: t => look.torn * (1.15 - t * 0.35)
      },
      ...{
        foam: t => look.foam * Math.pow(t, 1.6) * 1.1,
        shade: t => 0.25 - t * 0.25 + state * 0.06
      }
    }
  );
};

/** the water coming back to him: from the splash to his raised hand, then around him */
const comeBack = (water, progress, torn) => {
  const from = [
    [IMPACT + 6, 113, -9, 0.6],
    [IMPACT - 2, 110, -9, 2.4],
    [IMPACT - 8, 103, -9, 3],
    [99, 95, -9, 3.4],
    [98, 86, -9, 3.4],
    [93, 78, -9, 3.4],
    [85, 74.5, -9, 3.2],
    [77, 73, -9, 3],
    [67, 69, -9, 3],
    [57, 69, -9, 2.8],
    [50, 74, -9, 2.4],
    [46, 80, -9, 2],
    [45, 85, -9, 1.6],
    [46, 89, -9, 1.2],
    [48, 92, -9, 1],
    [50, 94, -9, 0.8],
    [52, 95, -9, 0.6],
    [54, 96, -9, 0.4]
  ];
  // the end that goes last in the ready stream is the one that comes from the splash
  const to = [...READY_STREAM].reverse();
  stream(
    water,
    from.map((p, i) => p.map((v, n) => lerp(v, to[i][n], progress))),
    {
      ...{
        torn,
        seed: 3,
        flow: progress,
        shade: t => along(READY_SHADE)(1 - t) * progress
      }
    }
  );
};

const attackWater = {
  1: water => {
    const path = shaken((x, y, z, w, i) => [
      lerp(x, ORB[0] + Math.cos(i * 0.55) * 17, 0.55),
      lerp(y, ORB[1] - 6 + Math.sin(i * 0.55) * 14, 0.55),
      z,
      w
    ]);
    stream(water, path, { seed: 3, flow: 0.3, shade: along(READY_SHADE) });
  },
  2: water => gather(water, 2, 0.1),
  3: water => {
    gather(water, 3, 0.6);
    orb(water, 3, 4, 0.35);
  },
  4: water => {
    orb(water, 4, 7, 0.62);
    gather(water, 4, 0.72);
    spray(water, ...ORB, 9, 2, {
      from: 90,
      to: 300,
      slow: 6,
      fast: 9,
      gravity: 0,
      seed: 17
    });
  },
  // the ball is pressed against the ground as he crouches, and throws him up
  5: water => {
    orb(water, 5, 7.5, 0.8, SQUAT_ORB);
    gather(water, 5, 0.8, SQUAT_ORB);
    ripple(water, 52, 13, 1.2, { foam: 0.2 });
  },
  6: water => {
    orb(water, 6, 6.5, 1.15, SQUAT_ORB);
    gather(water, 6, 0.9, SQUAT_ORB);
    ripple(water, 53, 19, 1.4, { foam: 0.6 });
    spray(water, ...SQUAT_ORB, 8, 2, {
      ...{ from: 170, to: 350, slow: 4, fast: 8, gravity: 0.2, seed: 23 }
    });
  },
  7: water => {
    stream(
      water,
      [
        [40, 113, -9, 2.5],
        [42, 104, -9, 5],
        [47, 95, -9, 5.5],
        [53, 86, -9, 4.5],
        [57, 77, -9, 2.6],
        [60, 70, -9, 0.6]
      ],
      { seed: 8, varied: true, foam: t => 1 - t * 1.3, ripple: 1.3 }
    );
    splash(water, 54, 1, { count: 6, height: 20, spread: 17, width: 3, foam: 1 });
    ripple(water, 55, 23, 1.6, { foam: 0.8 });
  },
  8: water => {
    hoop(water, 99, 380, { seed: 1, width: 5.5 });
    spray(water, 60, 112, 9, 1, {
      from: -170,
      to: -10,
      seed: 3,
      slow: 4,
      fast: 10
    });
    ripple(water, 62, 15, 1.4, { foam: 0.6 });
  },
  9: water => {
    hoop(water, 97, 420, { torn: 0.5, foam: 0.1, seed: 1, width: 4 });
    hoop(water, 84, 560, { seed: 2, width: 6, rx: 34 });
    spray(water, 60, 112, 9, 2, {
      from: -170,
      to: -10,
      seed: 3,
      slow: 4,
      fast: 10
    });
    ripple(water, 62, 24, 1.2, { torn: 0.35 });
  },
  10: water => {
    hoop(water, 82, 590, { torn: 0.52, foam: 0.1, seed: 2, width: 4, rx: 36 });
    stream(
      water,
      arc({
        center: [62, 70],
        rx: 31,
        ry: 33,
        from: 60,
        to: 300,
        width: swell(9, 0.8)
      }),
      {
        ...{
          seed: 5,
          foam: t => t * t,
          flow: 0.1,
          ripple: 1.4,
          varied: true,
          shade: t => 0.3 - t * 0.3
        }
      }
    );
    spray(water, 60, 112, 9, 3, {
      from: -170,
      to: -10,
      seed: 3,
      slow: 4,
      fast: 10
    });
  },
  11: water => {
    wave(water, 0);
    splash(water, IMPACT, 0.6, {
      height: 26,
      spread: 19,
      width: 4.4,
      foam: 1.2
    });
    ripple(water, IMPACT, 14, 2, { foam: 1 });
  },
  12: water => {
    wave(water, 1);
    splash(water, IMPACT, 1.7, { height: 44, spread: 20, width: 5, foam: 1.1 });
    spray(water, IMPACT, 104, 13, 1, { slow: 5, fast: 9.5, seed: 4 });
    ripple(water, IMPACT - 5, 19, 1.8, { foam: 0.8 });
  },
  13: water => {
    wave(water, 2);
    splash(water, IMPACT, 2.7, { height: 44, spread: 20, width: 5, foam: 0.9 });
    spray(water, IMPACT - 2, 104, 13, 2, { slow: 5, fast: 9.5, seed: 4 });
    ripple(water, IMPACT - 9, 25, 1.4, { foam: 0.3, torn: 0.15 });
  },
  14: water => {
    wave(water, 3);
    splash(water, IMPACT, 3.8, { height: 44, spread: 20, width: 5, foam: 0.6 });
    spray(water, IMPACT - 3, 104, 13, 3, { slow: 5, fast: 9.5, seed: 4 });
    ripple(water, IMPACT - 13, 31, 1.2, { torn: 0.35 });
  },
  15: water => {
    splash(water, IMPACT, 4.8, { height: 44, spread: 20, width: 5, foam: 0.2 });
    spray(water, IMPACT - 4, 104, 13, 4, { slow: 5, fast: 9.5, seed: 4 });
    ripple(water, IMPACT - 15, 34, 1, { torn: 0.55 });
  },
  16: water => {
    comeBack(water, 0, 0);
    spray(water, IMPACT - 5, 104, 13, 5, { slow: 5, fast: 9.5, seed: 4 });
  },
  17: water => comeBack(water, 0.55, 0),
  18: water => comeBack(water, 0.93, 0)
};

// the colors of the sprite from the darkest to the brightest
const GLOWS = ['fdebaghW', 'iIUChW', 'zyxvwW', 'prtsqW'];
/** lights up the whole sprite: every color moves up by some steps */
const flash = (frame, steps) =>
  frame.replace(/[^.#]/g, letter => {
    const glow = GLOWS.find(ramp => ramp.includes(letter));
    if (!glow) return letter;
    return glow[Math.min(glow.length - 1, glow.indexOf(letter) + steps)];
  });
// the wave hits the ground
const IMPACT_FRAME = 11;
const FLASHES = { [IMPACT_FRAME]: 3, [IMPACT_FRAME + 1]: 1 };

const attack = animator => {
  const rendered = render(animator, 20, attackPose, (water, frame) =>
    attackWater[frame]?.(water)
  );
  const frames = rendered.map((frame, i) => flash(frame, FLASHES[i] ?? 0));
  // it starts and ends on the drawing
  return { frames: [ready(), ...frames.slice(1, -1), ready()] };
};

/**
 * Death: he loses hold of the stream, falls to his knees, and turns to water himself
 */

const kneeling = pose({
  ...{ px: 61, py: 104, nx: 4, ny: -8.5, cyaw: 70, pyaw: 45, hx: 5, hy: 2 },
  ...{ rhx: -5, rhy: 13, rhz: 5, lhx: 8, lhy: 11, lhz: 2 },
  ...{
    rfx: 47,
    rfy: 113,
    rfz: 2,
    ra: -172,
    rk: 20,
    lfx: 72,
    lfz: -2,
    la: -160,
    lk: 5
  }
});
const deathPose = keyframes([
  [0, struck],
  [1, reeling, 'linear'],
  [2, { ...reeling, px: 60, py: 94 }, 'linear'],
  [4, { ...kneeling, py: 102, hy: 0 }, 'in'],
  [6, kneeling]
]);

const WATERY = {
  '#': 'a',
  z: 'e',
  y: 'e',
  x: 'b',
  i: 'f',
  I: 'e',
  U: 'b',
  C: 'a',
  h: 'g',
  W: 'W'
};
/** the body turned to water below a height, from his feet up */
const turnToWater = (body, height) =>
  [...body]
    .map((letter, k) => {
      const [x, y] = [k % WIDTH, Math.floor(k / WIDTH)];
      const edge = height + (hash(x >> 1, 4) - 0.5) * 5;
      if (letter === '.' || y < edge) return letter;
      return y < edge + 1.5 ? 'g' : (WATERY[letter] ?? 'g');
    })
    .join('');
/** the body of water sinking into a puddle: how much of its height is left, and how much wider it gets */
const melt = (body, { left, spread }) => {
  const ground = 115;
  const center = 60;
  return Array.from({ length: WIDTH * HEIGHT }, (_, k) => {
    const [x, y] = [k % WIDTH, Math.floor(k / WIDTH)];
    if (y > ground) return '.';
    const height = (ground - y) / left;
    // the bottom spreads more than the top
    const wider = 1 + (spread - 1) * Math.max(0, 1 - height / 34);
    const wobble = Math.sin(height * 0.45 + left * 9) * (1 - left) * 1.6;
    const sourceX = Math.round(center + (x - center) / wider + wobble);
    const sourceY = Math.round(ground - height);
    return sourceY < 0 ? '.' : (body[sourceY * WIDTH + sourceX] ?? '.');
  }).join('');
};
const MELTING = {
  8: { left: 0.92, spread: 1.05 },
  9: { left: 0.7, spread: 1.2 },
  10: { left: 0.42, spread: 1.35 },
  11: { left: 0.2, spread: 1.5 }
};

const death = animator => {
  const waterAt = (water, frame) => {
    if (frame < 5) {
      const fall = [0, 1, 5, 14, 27][frame];
      const path = shaken((x, y, z, w, i) => [
        x + (x - 63) * 0.03 * frame,
        Math.min(
          113,
          y + fall * (0.7 + 0.6 * hash(i, 3)) + Math.sin(i * 1.9) * frame * 0.5
        ),
        z,
        w * (1 - frame * 0.1)
      ]);
      stream(water, path, {
        ...{ shade: along(READY_SHADE), seed: 3, flow: frame * 0.25 },
        ...{
          torn: [0.15, 0.32, 0.42, 0.5, 0.58][frame],
          foam: [0.7, 0.25, 0, 0, 0][frame]
        }
      });
      spray(water, 66, 82, 12, frame + 1, {
        from: -200,
        to: 20,
        slow: 4,
        fast: 9,
        life: 6,
        seed: 8
      });
    }
    // what falls hits the ground
    for (const [x, start, seed] of [
      [44, 4, 11],
      [84, 4.6, 12]
    ]) {
      splash(water, x, frame - start, {
        count: 5,
        height: 13,
        spread: 9,
        width: 1.8,
        life: 4,
        seed,
        foam: 0.6
      });
    }
    if (frame >= 4 && frame < 11) {
      ripple(water, 62, 24 + (frame - 4) * 1.2, 1.5, {
        torn: [0, 0.2, 0.35, 0.3, 0.2, 0.1, 0][frame - 4]
      });
    }
    // the last of him rises, then the puddle sinks into the ground
    if (frame >= 10) {
      const age = frame - 10;
      splash(water, 62, age + 0.6, {
        height: 22,
        spread: 22,
        width: 3.4,
        life: 5,
        seed: 21,
        foam: 0.7
      });
      spray(water, 62, 104, 14, age, { slow: 4, fast: 9, life: 6, seed: 31 });
    }
    const puddle = {
      11: [27, 0],
      12: [31, 0.1],
      13: [30, 0.35],
      14: [26, 0.58],
      15: [20, 0.75]
    }[frame];
    if (puddle) ripple(water, 62, puddle[0], 1.8, { torn: puddle[1] });
  };
  const bodyAt = (body, frame) => {
    if (frame < 5) return body;
    if (frame > 11) return '.'.repeat(WIDTH * HEIGHT);
    const watery = turnToWater(body, [104, 94, 78][frame - 5] ?? 0);
    return MELTING[frame] ? melt(watery, MELTING[frame]) : watery;
  };
  return { frames: render(animator, 16, deathPose, waterAt, { bodyAt }) };
};

export const clips = { attack, breathing, death, hit, idle, run };
