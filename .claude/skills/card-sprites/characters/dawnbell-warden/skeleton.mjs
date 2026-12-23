import { bendLimb } from '../../lib/parts.mjs';
import { add, DEG, mul, norm, rotY, sub, vlerp } from '../../lib/vectors.mjs';

/**
 * The ready pose, and every number a pose is made of. Angles are in degrees, yaw 0 faces right and 90 the viewer
 * - px, py, pz: pelvis. nx, ny, nz: neck, from the pelvis. hx, hy: nudges the head
 * - pyaw, cyaw, hyaw: where the pelvis, chest and head face. spin: turns the whole body
 * - rh*, lh*: hands, from the neck. rel, lel: how much each elbow drops. rf*, lf*: feet, on the canvas
 * - ra, rt: angle and tilt of the haft in the right hand. aim: how much it points at the bell instead (0 to 1)
 * - ca, ct: angle and tilt the bell hangs along. cl: length of its chain, cs: how much the chain sags
 * - bx, by, bz: the bell's own position, null to hang from the haft. bdx, bdy: nudges it when it hangs
 * - cam: the camera's height
 */
export const BASE = {
  ...{ px: 52, py: 61.5, pz: 0, nx: 3.5, ny: -15.5, nz: 0.5, hx: 0, hy: 0 },
  ...{ pyaw: 48, cyaw: 74, hyaw: 20, spin: 0, cam: 0.18 },
  ...{ rhx: -18, rhy: -10, rhz: 3, lhx: 14.4, lhy: 1, lhz: 7, rel: 0.5, lel: 1 },
  ...{ rfx: 36, rfy: 82, rfz: 5, lfx: 68, lfy: 82, lfz: -4 },
  ...{ ra: -146, rt: 0, aim: 0, ca: 92, ct: 20, cl: 14, cs: 0 },
  ...{ bx: null, by: null, bz: 0, bdx: 0, bdy: 0 }
};

const ARM = 9.5;
const LEG = 11.4;
const ANKLE_HEIGHT = 1.6;
const SHOULDER_WIDTH = 7.4;
const HIP_WIDTH = 3.1;
export const HAFT_LENGTH = 14;

const facing = yaw => [Math.cos(yaw), 0, Math.sin(yaw)];
const rightOf = yaw => [-Math.sin(yaw), 0, Math.cos(yaw)];
const direction = (angle, tilt) => {
  const [a, t] = [angle * DEG, tilt * DEG];
  return [Math.cos(a) * Math.cos(t), Math.sin(a) * Math.cos(t), Math.sin(t)];
};

export const skeleton = pose => {
  const spin = pose.spin * DEG;
  const pelvis = [pose.px, pose.py, pose.pz];
  const spun = p => rotY(p, spin, pelvis);

  const neckAtRest = add(pelvis, [pose.nx, pose.ny, pose.nz]);
  const neck = spun(neckAtRest);
  const up = norm(sub(neck, pelvis));
  const hipYaw = (pose.pyaw + pose.spin) * DEG;
  const chestYaw = (pose.cyaw + pose.spin) * DEG;
  const [hipForward, hipRight] = [facing(hipYaw), rightOf(hipYaw)];
  const [chestForward, chestRight] = [facing(chestYaw), rightOf(chestYaw)];

  // side is 1 for the right, -1 for the left
  const arm = (side, x, y, z, elbowDrop) => {
    // the shoulder follows a raised arm
    const lift = Math.min(1, Math.max(0, -y / 10));
    const shoulder = add(
      add(neck, mul(up, -2.4 + lift * 4)),
      mul(chestRight, side * (SHOULDER_WIDTH + lift * 3.4))
    );
    const pole = add(
      mul(chestRight, side * 0.7),
      add([0, 0.9 * elbowDrop, 0], mul(chestForward, -0.4))
    );
    const target = spun(add(neckAtRest, [x, y, z]));
    const [elbow, hand] = bendLimb(shoulder, target, ARM, ARM, pole);
    return { shoulder, elbow, hand };
  };
  const leg = (side, x, y, z) => {
    const hip = add(pelvis, mul(hipRight, side * HIP_WIDTH));
    const ankle = add(spun([x, y, z]), [0, -ANKLE_HEIGHT, 0]);
    const pole = add(hipForward, [0, -0.3, 0]);
    const [knee, foot] = bendLimb(hip, ankle, LEG, LEG, pole);
    return { hip, knee, foot };
  };
  const right = {
    ...arm(1, pose.rhx, pose.rhy, pose.rhz, pose.rel),
    ...leg(1, pose.rfx, pose.rfy, pose.rfz)
  };
  const left = {
    ...arm(-1, pose.lhx, pose.lhy, pose.lhz, pose.lel),
    ...leg(-1, pose.lfx, pose.lfy, pose.lfz)
  };

  const bellPosition = pose.bx == null ? null : [pose.bx, pose.by, pose.bz];
  let haftDirection = rotY(direction(pose.ra, pose.rt), spin);
  if (bellPosition && pose.aim) {
    const toBell = norm(sub(bellPosition, right.hand));
    haftDirection = norm(vlerp(haftDirection, toBell, pose.aim));
  }
  const haftTip = add(right.hand, mul(haftDirection, HAFT_LENGTH));
  const bellDirection = direction(pose.ca, pose.ct);
  const hanging = add(add(haftTip, mul(bellDirection, pose.cl)), [pose.bdx, pose.bdy, 0]);

  const head = add(add(neck, mul(up, 4.4)), mul(chestForward, 1.9));
  return {
    pose,
    pelvis,
    neck,
    up,
    hipForward,
    hipRight,
    chestForward,
    chestRight,
    right,
    left,
    haftDirection,
    haftTip,
    bell: bellPosition ?? hanging,
    bellDirection,
    head: add(head, [pose.hx, pose.hy, 0]),
    headYaw: pose.hyaw + pose.spin
  };
};
