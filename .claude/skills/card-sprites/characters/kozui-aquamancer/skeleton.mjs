import { bendLimb } from '../../lib/parts.mjs';
import { add, DEG, mul, norm, sub, vlerp } from '../../lib/vectors.mjs';

/**
 * The ready pose, and every number a pose is made of. Positions are in canvas pixels, z toward the viewer,
 * angles in degrees, yaw 0 faces right and 90 the viewer
 * - px, py, pz: pelvis. nx, ny, nz: neck, from the pelvis. arch: pushes the chest forward
 * - hx, hy, hz: nudges the head. hyaw: where he looks. gust: over 0.5, his hair is blown back
 * - pyaw, cyaw: where the pelvis and chest face
 * - rh*, lh*: hands, from the neck. rel, lel: how much each elbow drops
 * - rf*, lf*: tips of the toes. ra, la: angle from the toes up to the ankle
 * - rk, lk: yaw each knee points at
 */
export const BASE = {
  ...{ px: 66.5, py: 88.5, pz: 0, nx: -3.5, ny: -9, nz: 0, arch: 0.6 },
  ...{ hx: 0, hy: 0, hz: 0, hyaw: 20, gust: 0, pyaw: 95, cyaw: 100 },
  ...{
    rhx: 0.5,
    rhy: -12.5,
    rhz: 2,
    rel: 0.4,
    lhx: 9.5,
    lhy: 5.5,
    lhz: 2,
    lel: 0.6
  },
  ...{ rfx: 67, rfy: 99, rfz: 3, ra: 218, rk: 128 },
  ...{ lfx: 59.5, lfy: 114.5, lfz: -2, la: -62, lk: 10 },
  cam: 0.12
};

const UPPER_ARM = 6;
const FOREARM = 7;
const THIGH = 10.5;
const SHIN = 11.5;
const FOOT = 5;
const SHOULDER_WIDTH = 4;
const HIP_WIDTH = 2.4;

const facing = yaw => [Math.cos(yaw * DEG), 0, Math.sin(yaw * DEG)];
const rightOf = yaw => [-Math.sin(yaw * DEG), 0, Math.cos(yaw * DEG)];

export const skeleton = pose => {
  const pelvis = [pose.px, pose.py, pose.pz];
  const neck = add(pelvis, [pose.nx, pose.ny, pose.nz]);
  const up = norm(sub(neck, pelvis));
  const [hipForward, hipRight] = [facing(pose.pyaw), rightOf(pose.pyaw)];
  const [chestForward, chestRight] = [facing(pose.cyaw), rightOf(pose.cyaw)];
  const chest = add(vlerp(pelvis, neck, 0.72), mul(chestForward, pose.arch));

  // side is 1 for the right, -1 for the left
  const arm = (side, x, y, z, elbowDrop) => {
    // the shoulder follows a raised arm
    const lift = Math.min(1, Math.max(0, -y / 10));
    const shoulder = add(
      add(neck, mul(up, -1.6 + lift * 1.4)),
      mul(chestRight, side * (SHOULDER_WIDTH - lift * 1.2))
    );
    const pole = add(
      mul(chestRight, side * 0.7),
      add([0, 0.9 * elbowDrop, 0], mul(chestForward, -0.4))
    );
    const [elbow, hand] = bendLimb(
      shoulder,
      add(neck, [x, y, z]),
      UPPER_ARM,
      FOREARM,
      pole
    );
    return { shoulder, elbow, hand };
  };
  const leg = (side, toes, ankleAngle, kneeYaw) => {
    const hip = add(pelvis, mul(hipRight, side * HIP_WIDTH));
    const a = ankleAngle * DEG;
    const wanted = add(toes, [Math.cos(a) * FOOT, Math.sin(a) * FOOT, 0]);
    const [knee, ankle] = bendLimb(hip, wanted, THIGH, SHIN, facing(kneeYaw));
    return { hip, knee, ankle, toes: add(ankle, sub(toes, wanted)) };
  };
  return {
    pose,
    pelvis,
    chest,
    neck,
    up,
    hipForward,
    hipRight,
    chestForward,
    chestRight,
    right: {
      ...arm(1, pose.rhx, pose.rhy, pose.rhz, pose.rel),
      ...leg(1, [pose.rfx, pose.rfy, pose.rfz], pose.ra, pose.rk)
    },
    left: {
      ...arm(-1, pose.lhx, pose.lhy, pose.lhz, pose.lel),
      ...leg(-1, [pose.lfx, pose.lfy, pose.lfz], pose.la, pose.lk)
    },
    head: add(neck, [-5.5 + pose.hx, -3 + pose.hy, 2 + pose.hz])
  };
};
