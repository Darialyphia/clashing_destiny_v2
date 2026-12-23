// 3D vectors as [x, y, z] arrays, in sprite pixels: x right, y down, z toward the viewer
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
export const len = a => Math.hypot(...a);
export const norm = a => mul(a, 1 / (len(a) || 1));
export const lerp = (a, b, t) => a + (b - a) * t;
export const vlerp = (a, b, t) => [0, 1, 2].map(i => lerp(a[i], b[i], t));

/** rotates a point around the vertical axis through a center */
export const rotY = (p, angle, center = [0, 0, 0]) => {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const x = p[0] - center[0];
  const z = p[2] - center[2];
  return [center[0] + x * c - z * s, p[1], center[2] + x * s + z * c];
};

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

/** pseudo random number in [0, 1), always the same for the same inputs: renders are reproducible */
export const hash = (i, seed) => {
  const v = Math.sin(i * 91.7 + seed * 47.3) * 43758.5453;
  return v - Math.floor(v);
};
