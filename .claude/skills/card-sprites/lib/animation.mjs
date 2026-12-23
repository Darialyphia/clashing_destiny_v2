/**
 * Turns the poses of a character into frames, while its cloth follows
 *
 * a character is { id, model, clips }, its model is:
 * - BASE: the ready pose, a flat object of numbers
 * - skeleton(pose): the joints
 * - makeCloth(skeleton): an object of named Cloth
 * - stepCloth(cloth, skeleton, wind, options)
 * - draw(scene, skeleton, cloth, pose, options)
 */
import { Buffer3D, GROUND, toPixels } from './renderer.mjs';
import { lerp } from './vectors.mjs';

// simulation steps per frame
const SUBSTEPS = 16;
// how long the cloth of a character that starts in its first pose falls before the clip starts
const SETTLING_STEPS = 400;

const EASINGS = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  in: t => t * t,
  out: t => 1 - (1 - t) * (1 - t)
};

const mixPoses = (a, b, t) =>
  Object.fromEntries(Object.keys(a).map(key => [key, lerp(a[key], b[key], t)]));

/** the pose at any time from [frame, pose, easing from the previous one = 'smooth'] keys */
export const keyframes = keys => t => {
  if (t <= keys[0][0]) return keys[0][1];
  const next = keys.findIndex(([frame]) => t <= frame);
  if (next < 0) return keys.at(-1)[1];
  const [from, a] = keys[next - 1];
  const [to, b, easing = 'smooth'] = keys[next];
  return mixPoses(a, b, EASINGS[easing]((t - from) / (to - from)));
};

/** the value of a looping list at a time: moves in whole pixels, without in-betweens */
export const stepped = (values, t) => {
  const length = values.length;
  return values[((Math.floor(t + 1e-6) % length) + length) % length];
};

/** a gust that loops a number of times over a clip. speed is negative toward the back */
export const breeze =
  (loops, frames, speed = -0.24, strength = 0.13) =>
  t => {
    const phase = (t / frames) * Math.PI * 2 * loops;
    return p => [
      speed + strength * Math.sin(phase + p[0] * 0.2),
      strength * Math.sin(phase + p[0] * 0.22 + 1),
      strength * 0.8 * Math.sin(phase + p[1] * 0.2)
    ];
  };

const freeze = cloth =>
  Object.fromEntries(
    Object.entries(cloth).map(([name, sheet]) => {
      const vertices = sheet.vertices();
      return [name, { rows: sheet.rows, vertices: () => vertices }];
    })
  );

/** the frozen cloth carried along by the body: fully where it is attached, not at all at its hem */
const carry = (frozen, dx, dy) =>
  Object.fromEntries(
    Object.entries(frozen).map(([name, { rows, vertices }]) => [
      name,
      {
        rows,
        vertices: () => {
          const all = vertices();
          const columns = all.length / rows;
          return all.map((vertex, n) => {
            const follow = 1 - Math.floor(n / columns) / (rows - 1);
            const [x, y, z] = vertex.p;
            return { ...vertex, p: [x + dx * follow, y + dy * follow, z] };
          });
        }
      }
    ])
  );

export const saveCloth = cloth =>
  Object.fromEntries(
    Object.entries(cloth).map(([name, { points, previous }]) => [
      name,
      { points, previous }
    ])
  );

export const createAnimator = (model, readyCloth) => {
  const loadReadyCloth = () => {
    const cloth = model.makeCloth(model.skeleton(model.BASE));
    for (const name of Object.keys(cloth)) {
      Object.assign(cloth[name], structuredClone(readyCloth[name]));
    }
    return cloth;
  };

  const pullToward = (cloth, target, strength) => {
    for (const name of Object.keys(cloth)) {
      cloth[name].points.forEach((p, n) => {
        for (let axis = 0; axis < 3; axis++) {
          const pull = (target[name].points[n][axis] - p[axis]) * strength;
          p[axis] += pull;
          cloth[name].previous[n][axis] += pull;
        }
      });
    }
  };

  const drawFrame = (frame, pose, cloth, decorate) => {
    const scene = { buffer: new Buffer3D(pose.cam), lines: [], stamps: [] };
    // the ground: nothing goes below the feet
    scene.buffer.floor = Math.ceil(GROUND);
    const skeleton = model.skeleton(pose);
    const { effects = [], ...options } = decorate?.(frame, scene, skeleton) ?? {};
    model.draw(scene, skeleton, cloth, pose, options);
    for (const effect of effects) effect(scene);
    return toPixels(scene.buffer, scene);
  };

  /**
   * renders frames of a pose over time
   * - wind: see breeze
   * - fromReady: starts with the cloth as breathing leaves it, so the clip follows on from it
   * - warmupLoops: plays the clip this many times before recording, for loops
   * - hold: the cloth keeps each drawing for this many frames, which reads as pixel art rather than 3D
   * - settleFrom: from this frame, brings the cloth back to where breathing starts
   * - clothOptions(t): given to the model's stepCloth
   * - decorate(frame, scene, skeleton): options for the model's draw, and effects: [scene => void] drawn over it
   */
  const animate = (
    frames,
    poseAt,
    wind,
    {
      fromReady = false,
      warmupLoops = 0,
      hold = 0,
      settleFrom = null,
      clothOptions = () => ({}),
      decorate
    } = {}
  ) => {
    const skeletonAt = t => model.skeleton(poseAt(t));
    const cloth = fromReady ? loadReadyCloth() : model.makeCloth(skeletonAt(0));
    if (!fromReady) {
      for (let i = 0; i < SETTLING_STEPS; i++) {
        model.stepCloth(cloth, skeletonAt(0), wind(0));
      }
    }
    const ready = settleFrom == null ? null : loadReadyCloth();

    const rendered = [];
    let held = null;
    for (let loop = warmupLoops; loop >= 0; loop--) {
      for (let frame = 0; frame < frames; frame++) {
        if (loop === 0) {
          const pose = poseAt(frame);
          let drawn = cloth;
          if (hold) {
            if (frame % hold === 0) held = { cloth: freeze(cloth), pose };
            drawn = carry(held.cloth, pose.px - held.pose.px, pose.py - held.pose.py);
          }
          rendered.push(drawFrame(frame, pose, drawn, decorate));
        }
        for (let step = 1; step <= SUBSTEPS; step++) {
          const t = frame + step / SUBSTEPS;
          model.stepCloth(cloth, skeletonAt(t), wind(t), clothOptions(t));
          if (ready && t > settleFrom) {
            pullToward(cloth, ready, Math.min(1, 0.03 + (t - settleFrom) * 0.05));
          }
        }
      }
    }
    return { frames: rendered, cloth };
  };

  return { animate };
};
