import { Cloth } from '../../lib/cloth.mjs';
import { add, DEG, mul, sub } from '../../lib/vectors.mjs';

const LOCKS = 5;
const POINTS = 6;
// how long each lock is, from the top of his head down
const LENGTHS = [9, 13, 11.5, 12.5, 8];

// the simulation has its own ground, higher than his: the locks are simulated this much above it
const LIFT = 40;

const behind = k => [-Math.cos(k.pose.hyaw * DEG), 0, -Math.sin(k.pose.hyaw * DEG)];
/** where each lock grows: on the back of his skull, whichever way he looks */
const root = (k, i) => {
  const y = -4 + i * 1.8;
  const out = Math.sqrt(Math.max(0, 1 - (y / 6.5) ** 2)) * 4;
  return add(add(k.head, [-1.5, y - LIFT, -1.5]), mul(behind(k), out));
};
/** how it is styled: swept back, a bit down */
const styled = (k, i, j) => {
  const t = (j / (POINTS - 1)) * LENGTHS[i];
  return add(root(k, i), add(mul(behind(k), t * 0.72), [0, t * (0.08 + i * 0.16), 0]));
};

export const makeHair = k => ({
  locks: new Cloth(LOCKS, POINTS, (i, j) => styled(k, i, j), (_, j) => j === 0, {
    ...{ drag: 0.06, gravity: 0.004, bend: 0.1 }
  })
});

/**
 * the points of each lock, from its root to its tip
 * the first frame of a clip is drawn before its first step: the locks are carried to where the head is
 */
export const getLocks = ({ locks }, k) =>
  Array.from({ length: LOCKS }, (_, i) => {
    const carried = add(sub(root(k, i), locks.points[i]), [0, LIFT, 0]);
    return Array.from({ length: POINTS }, (_, j) =>
      add(locks.points[j * LOCKS + i], carried)
    );
  });

export const stepHair = ({ locks }, k, wind) => {
  // the tips are the freest
  for (let j = 1; j < POINTS; j++) {
    for (let i = 0; i < LOCKS; i++) {
      const n = j * LOCKS + i;
      const target = styled(k, i, j);
      for (let axis = 0; axis < 3; axis++) {
        const pull = (target[axis] - locks.points[n][axis]) * (0.035 / j);
        locks.points[n][axis] += pull;
        locks.previous[n][axis] += pull * 0.4;
      }
    }
  }
  locks.step(i => root(k, i), [], wind);
};
