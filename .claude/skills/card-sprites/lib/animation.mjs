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
    const scene = { buffer: new Buffer3D(pose.cam, model.view), lines: [], stamps: [] };
    // the ground: nothing goes below the feet
    scene.buffer.floor = Math.ceil(GROUND);
    const skeleton = model.skeleton(pose);
    const { effects = [], ...options } = decorate?.(frame, scene, skeleton) ?? {};
    model.draw(scene, skeleton, cloth, pose, options);
    for (const effect of effects) effect(scene);
    return toPixels(scene.buffer, scene);
  };

  /** the cloth of a pose held for some frames, once it is at rest in the wind */
  const settle = (pose, wind, frames) => {
    const skeleton = model.skeleton(pose);
    const cloth = model.makeCloth(skeleton);
    for (let i = 0; i < SETTLING_STEPS; i++) model.stepCloth(cloth, skeleton, wind(0));
    for (let step = 1; step <= frames * SUBSTEPS; step++) {
      model.stepCloth(cloth, skeleton, wind(step / SUBSTEPS));
    }
    return cloth;
  };

  /**
   * renders frames of a pose over time, starting with the cloth as breathing leaves it
   * - wind: see breeze
   * - warmupLoops: plays the clip this many times before recording, for loops
   * - settleFrom: from this frame, brings the cloth back to where it started
   * - clothOptions(t): given to the model's stepCloth
   * - decorate(frame, scene, skeleton): options for the model's draw, and effects: [scene => void] drawn over it
   */
  const animate = (
    frames,
    poseAt,
    wind,
    { warmupLoops = 0, settleFrom = null, clothOptions = () => ({}), decorate } = {}
  ) => {
    const cloth = loadReadyCloth();
    const ready = settleFrom == null ? null : loadReadyCloth();
    const rendered = [];
    for (let loop = warmupLoops; loop >= 0; loop--) {
      for (let frame = 0; frame < frames; frame++) {
        if (loop === 0) rendered.push(drawFrame(frame, poseAt(frame), cloth, decorate));
        for (let step = 1; step <= SUBSTEPS; step++) {
          const t = frame + step / SUBSTEPS;
          model.stepCloth(cloth, model.skeleton(poseAt(t)), wind(t), clothOptions(t));
          if (ready && t > settleFrom) {
            pullToward(cloth, ready, Math.min(1, 0.03 + (t - settleFrom) * 0.05));
          }
        }
      }
    }
    return { frames: rendered, cloth };
  };

  return { animate, settle };
};
