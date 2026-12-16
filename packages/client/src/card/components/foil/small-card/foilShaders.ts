/**
 * Shaders of the crystal foil.
 *
 * Everything is computed in "art pixels": the grid the card frame is drawn on, y going down.
 * Anything with a shape (facets, gold, stars, flames) is snapped to that grid so the foil reads as
 * pixel art, only light falloffs are left smooth.
 *
 * Two plates are drawn per card:
 * - the back plate replaces the card frame: a cut crystal vault, molten gold lines, the sprite's aura
 * - the front plate relights the sprite, and holds what flies in front of it
 *
 * The lightning turns around the sprite: each plate draws the half of it that is on its side.
 * So does the disk of the singularity, a black hole behind the sprite that bends the card around it.
 */

export const VERTEX_SHADER = /* glsl */ `#version 300 es
void main() {
  // one triangle covering the whole viewport
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const COMMON = /* glsl */ `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec3 uTile;        // where the plate sits in the atlas: x, y, height, in device pixels
uniform float uScale;      // device pixels per art pixel
uniform vec2 uOrigin;      // position of the plate's top left corner on the card
uniform float uTime;
uniform float uSeed;       // 0..1, different for each card
uniform float uEnergy;     // 0 when the foil is dormant, 1 when it is fully awake
uniform float uHover;      // 0..1
uniform float uPulse;      // seconds since the last surge
uniform vec3 uLight;       // xy: where the light comes from, z: its strength
uniform vec3 uTintA;       // the two dominant colors of the sprite
uniform vec3 uTintB;
uniform sampler2D uSprite; // current frame of the sprite, premultiplied, with mipmaps
uniform vec4 uSpriteRect;  // position and size of that frame on the card
uniform vec2 uCard;        // size of the card
uniform vec2 uHeart;       // where the sprite stands on it
uniform float uBrilliance; // how much the crystal shines, 0..1: the less it does, the more the sprite stands out
uniform float uLightning;  // 1 when lightning turns around the sprite, 0 otherwise
uniform float uStrikePeriod; // seconds between two strikes
uniform float uSpin;        // how long the arcs have been spinning, in seconds at their normal speed
uniform float uDistance;    // how far from the sprite they are
uniform float uReach;       // how far from its middle they can go, whatever their distance
uniform vec4 uBody;        // center and half size of what is drawn in the frame of the sprite, on the card
uniform float uSingularity; // 1 when a black hole opens behind the sprite, 0 otherwise
uniform float uSwirl;       // how far its disk has turned, in seconds at its resting speed
uniform float uMotion;      // 0 when the player asked for less motion: nothing happens on its own

const float TAU = 6.2831853;

float sq(float x) { return x * x; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
    f.y
  );
}

// 4x4 ordered dithering: gradients are posterized, with the checkered transitions of pixel art
float bayer(vec2 p) {
  ivec2 i = ivec2(floor(p)) & 3;
  int x = i.x ^ i.y;
  int v = ((x & 1) << 3) | ((i.y & 1) << 2) | ((x & 2)) | ((i.y & 2) >> 1);
  return (float(v) + 0.5) / 16.0;
}
float posterize(float v, float steps, vec2 p) {
  return floor(clamp(v, 0.0, 1.0) * steps + bayer(p)) / steps;
}

// a hand picked iridescent loop, a raw HSV rainbow looks cheap
const vec3 HOLO[6] = vec3[6](
  vec3(1.00, 0.36, 0.78),
  vec3(0.58, 0.36, 1.00),
  vec3(0.26, 0.72, 1.00),
  vec3(0.42, 1.00, 0.86),
  vec3(1.00, 0.92, 0.52),
  vec3(1.00, 0.58, 0.40)
);
vec3 holo(float t) {
  t = fract(t) * 6.0;
  int i = int(t) % 6;
  return mix(HOLO[i], HOLO[(i + 1) % 6], smoothstep(0.0, 1.0, fract(t)));
}
// the iridescence leans on the sprite's own colors, so no two foils look the same
vec3 prism(float t) {
  vec3 own = mix(uTintA, uTintB, 0.5 + 0.5 * sin(t * TAU));
  return mix(holo(t), own, 0.3);
}

// a darker shade, as a pixel artist would pick it: its hue goes towards red and violet instead of brown
vec3 deepen(vec3 c) {
  return c * c * vec3(0.66, 0.3, 0.74) + vec3(0.1, 0.02, 0.16);
}

vec2 platePosition() {
  vec2 local = vec2(
    gl_FragCoord.x - uTile.x,
    uTile.z - (gl_FragCoord.y - uTile.y)
  );
  return local / uScale + uOrigin;
}

// blurred silhouette of the sprite
float silhouette(vec2 p, float lod) {
  vec2 uv = (p - uSpriteRect.xy) / uSpriteRect.zw;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  // fade out on the borders of the frame, where the blur is cut
  vec2 edge = min(uv, 1.0 - uv) * uSpriteRect.zw;
  return textureLod(uSprite, uv, lod).a * smoothstep(0.0, 5.0, min(edge.x, edge.y));
}

// the surge: a ring of light running out from the heart of the card, faster on a bigger card
float surge(vec2 p) {
  float r = length(p - uHeart);
  return exp(-sq((r - uPulse * length(uCard)) / 10.0)) * exp(-uPulse * 1.8);
}

// every few seconds, a band of light crosses the card diagonally
float sweep(vec2 p, float width) {
  float cycle = fract(uTime / 6.5 + uSeed);
  float position = mix(-60.0, uCard.x + uCard.y * 0.7 + 85.0, smoothstep(0.0, 0.26, cycle));
  return exp(-sq((p.x + p.y * 0.7 - position) / width));
}

// ---- the lightning: every few seconds a bolt strikes the sprite, and charges the arcs turning around it

const float ARCS = 4.0;
// how many times per second the small angles of the arcs change. Their big ones last longer, and spin along
// with them: if everything changed at once, they would flicker in place instead of turning
const float CRACKLE = 15.0;
const float WRITHE = 4.0;
// seconds for the lightning to go through all the colors
const float RAINBOW_PERIOD = 7.0;

// seconds since the last strike, and its number
vec2 lastStrike() {
  float t = uTime / uStrikePeriod + uSeed * 7.0;
  return vec2(fract(t) * uStrikePeriod, floor(t));
}
// nothing crackles on a dormant card
float current() {
  return uLightning * smoothstep(0.15, 0.8, uEnergy);
}
float flash() {
  return current() * exp(-lastStrike().x * 8.0);
}
// the shock wave of the strike
float thunder(vec2 p) {
  float age = lastStrike().x;
  return current() * exp(-sq((length(p - uBody.xy) - age * 190.0) / 8.0)) * exp(-age * 4.5);
}

// a broken line: its position at x, -0.5..0.5, then its slope
vec2 broken(float x, float seed) {
  float i = floor(x);
  float from = hash(vec2(i, seed));
  float to = hash(vec2(i + 1.0, seed));
  return vec2(mix(from, to, x - i) - 0.5, to - from);
}
// a bolt seen from its side: big angles, then small ones on top of them
vec2 bolt(float x, float bigSeed, float smallSeed) {
  vec2 big = broken(x / 11.0, bigSeed);
  vec2 small = broken(x / 4.0, smallSeed + 31.0);
  return vec2(big.x * 9.0 + small.x * 3.0, big.y * 9.0 / 11.0 + small.y * 3.0 / 4.0);
}

// adds a line to the lightning. x: how hot it is, y: its glow
void strike(inout vec2 lightning, float d, float width, float power) {
  lightning.x = max(lightning.x, step(d, width) * power);
  lightning.y += exp(-max(d - width, 0.0) * 0.42) * power;
}

// The arcs spin around the sprite while they rise along it, each one followed by its tail.
// side: 1 for what is in front of the sprite, -1 for what is behind
vec2 arcs(vec2 p, float side) {
  vec2 lightning = vec2(0.0);
  // too far for any of them
  if (any(greaterThan(abs(p - uBody.xy), uBody.zw + uDistance + vec2(52.0, 46.0)))) return lightning;
  float age = lastStrike().x;
  // a surge charges them as much as a strike
  float charge = max(0.55 + 0.25 * uHover, 1.15 * exp(-min(age, uPulse) * 0.55));
  for (float k = 0.0; k < ARCS; k++) {
    float birth = uTime * 0.3 + k / ARCS + uSeed * 3.0;
    float life = fract(birth);
    vec2 rnd = hash2(vec2(k * 3.7 + uSeed * 19.0, floor(birth)));
    float power = charge * smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.72, life);

    // an ellipse seen from slightly above, leaning on one side or the other
    float width = min(uBody.z + uDistance + 6.0 * rnd.y, uReach - 8.0 * rnd.y) * mix(1.08, 0.82, life) + 7.0 * exp(-age * 5.0);
    vec2 radius = vec2(width, width * (0.3 - 0.08 * uLight.y));
    float lean = (rnd.x - 0.5) * 0.75;
    vec2 q = p - uBody.xy - vec2(0.0, mix(0.85, -0.95, life) * uBody.w);
    q = vec2(q.x * cos(lean) + q.y * sin(lean), q.y * cos(lean) - q.x * sin(lean));

    float head = uSpin * (4.2 + 1.6 * rnd.y) + k * 2.1;
    // how far behind the head we are, in turns. The tail being lower than the head, one depends on the other
    float behind = 0.3;
    vec2 e;
    for (int i = 0; i < 3; i++) {
      e = (q - vec2(0.0, 13.0 * behind)) / radius;
      behind = fract((head - atan(e.y, e.x)) / TAU);
    }

    float seed = floor(uTime * CRACKLE + k * 0.37) * 1.7 + k * 23.0;
    float slowSeed = floor(uTime * WRITHE + k * 0.37) * 2.3 + k * 41.0;
    float turn = TAU * radius.x;
    if (e.y * side > -0.04) {
      float r = length(e);
      vec2 shape = bolt(behind * turn, slowSeed, seed);
      float d = abs((r - 1.0) * r / length(e / radius) - shape.x) / sqrt(1.0 + sq(shape.y));
      strike(lightning, d, 0.75, power * smoothstep(0.8, 0.15, behind));
    }

    // the forks
    for (float j = 0.0; j < 2.0; j++) {
      vec2 fork = hash2(vec2(slowSeed, j + 5.0));
      float start = 0.04 + 0.5 * fork.x;
      float theta = head - start * TAU;
      vec2 spoke = vec2(cos(theta), sin(theta));
      if (spoke.y * side < 0.0) continue;
      vec2 normal = normalize(spoke / radius);
      vec2 from = spoke * radius + vec2(0.0, 13.0 * start) + normal * bolt(start * turn, slowSeed, seed).x;
      // thrown outwards, and back
      vec2 direction = normalize(normal + vec2(normal.y, -normal.x) * (0.3 + 1.1 * fork.y));
      float reach = 8.0 + 13.0 * fork.y;
      vec2 local = vec2(dot(q - from, direction), dot(q - from, vec2(-direction.y, direction.x)));
      vec2 shape = broken(local.x / 4.5, seed + j * 7.0);
      float d = abs(local.y - shape.x * 6.0 * smoothstep(0.0, 4.0, local.x)) / sqrt(1.0 + sq(shape.y * 1.3));
      d = length(vec2(d, max(max(-local.x, local.x - reach), 0.0)));
      strike(lightning, d, 0.6, power * 0.85 * smoothstep(reach + 4.0, 2.0, local.x));
    }
  }
  return lightning * current();
}

// The color of the lightning turns like a rainbow. It is a bit ahead at the bottom of the sprite, so it flows
// along the arcs, and each card has its own.
vec3 electric(vec2 p) {
  float hue = uTime / RAINBOW_PERIOD + uSeed + dot(p - uBody.xy, vec2(0.0012, 0.003));
  vec3 color = clamp(abs(fract(hue + vec3(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
  // blue and violet are dark by nature
  return mix(color, vec3(1.0), 0.18 + 0.22 * (1.0 - luma(color)));
}
vec2 heat(vec2 lightning, vec2 p) {
  // the faintest glow is cut: it would only be lost pixels far from any arc
  float glow = min(max(lightning.y * 0.42 - 0.05, 0.0), 0.7);
  return vec2(posterize(lightning.x, 6.0, p), posterize(glow, 7.0, p));
}
// as it cools down, it goes from white to the color of its glow, then to a darker shade of it
vec3 boltColor(float heat, vec2 p) {
  vec3 color = mix(deepen(electric(p)) * 1.6, electric(p), smoothstep(0.2, 0.45, heat));
  return mix(color, vec3(0.96, 0.99, 1.0), smoothstep(0.45, 0.7, heat));
}

// ---- the singularity: a black hole behind the sprite. Its disk is seen from slightly above: the far half of it
// is behind the hole, the near half crosses in front of the sprite, and the light of the far half is bent over the
// top of the hole. Every few seconds it feeds, and throws what it can't swallow out of its poles.

// value noise that loops every \`period\` along x, to wrap around the disk without a seam
float loopNoise(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mod(i.x, period);
  float b = mod(i.x + 1.0, period);
  return mix(
    mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x),
    mix(hash(vec2(a, i.y + 1.0)), hash(vec2(b, i.y + 1.0)), f.x),
    f.y
  );
}

float awake() {
  return smoothstep(0.15, 0.8, uEnergy);
}

// seconds since it last fed
float feedAge() {
  return uMotion > 0.5 ? lastStrike().x : 99.0;
}
// 1 when it just fed, or when the card surged
float feeding() {
  return awake() * max(exp(-feedAge() * 2.2), exp(-uPulse * 1.6));
}

// where it is, and the radius of its shadow
vec3 hole() {
  // behind the sprite, but held towards the heart of the card: a big sprite would hide all of it,
  // or carry it out of the card
  vec2 c = mix(uBody.xy - vec2(0.0, uBody.w * 0.2), uHeart, 0.5);
  float r = clamp(max(uBody.z * 1.3, uBody.w * 0.7), 9.0, min(uReach * 0.52, uCard.x * 0.24));
  // and low enough for the light bent over it to stay on the card
  c.y = max(c.y, r * 1.25);
  // it opens wider when the card is stirred, and gulps on each surge
  r *= (0.94 + 0.08 * uHover + 0.12 * exp(-uPulse * 3.5)) * mix(0.8, 1.0, awake());
  return vec3(c, r);
}
float diskInner(vec3 h) { return h.z * 1.32; }
// it stays on the card
float diskOuter(vec3 h) { return min(min(h.z * 3.3, uReach * 0.9), min(h.x, uCard.x - h.x) - 3.0); }

// how flat the disk looks, and how much it leans: it follows the light, as if the player looked at it from there
vec2 diskTilt() {
  return vec2(clamp(0.17 - 0.06 * uLight.y, 0.1, 0.26), -uLight.x * 0.09);
}
vec2 lean(vec2 q, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec2(q.x * c + q.y * s, q.y * c - q.x * s);
}
// from the card to the plane of the disk: x along it, y towards the viewer
vec2 toDisk(vec2 q) {
  vec2 tilt = diskTilt();
  q = lean(q, tilt.y);
  return vec2(q.x, q.y / tilt.x);
}
vec2 fromDisk(vec2 d) {
  vec2 tilt = diskTilt();
  return lean(vec2(d.x, d.y * tilt.x), -tilt.y);
}

// the colors of the gas, from the coolest to the hottest
vec3 diskRamp(float heat) {
  vec3 c = mix(vec3(0.24, 0.04, 0.26), vec3(0.8, 0.13, 0.24), smoothstep(0.0, 0.22, heat));
  c = mix(c, vec3(1.0, 0.46, 0.15), smoothstep(0.18, 0.42, heat));
  c = mix(c, vec3(1.0, 0.8, 0.42), smoothstep(0.42, 0.68, heat));
  return mix(c, vec3(1.0, 0.98, 0.92), smoothstep(0.7, 0.95, heat));
}

// the gas of the disk at a point of its plane, premultiplied
vec4 gas(vec2 d, vec3 h, vec2 g) {
  float inner = diskInner(h);
  float outer = diskOuter(h);
  float r = length(d);
  if (r > outer || r < inner * 0.75) return vec4(0.0);
  float x = clamp((r - inner) / (outer - inner), 0.0, 1.0);
  // the inner orbits turn faster: the gas is sheared into thin streaks, carrying brighter clumps along
  float omega = pow(inner / max(r, inner), 1.5);
  float turn = atan(d.y, d.x) / TAU + uSwirl * omega * 0.32 + uSeed;
  float streaks = loopNoise(vec2(turn * 40.0, r * 0.8 + uSeed * 40.0), 40.0);
  float clumps = loopNoise(vec2(turn * 7.0, r * 0.16 + uSeed * 13.0), 7.0);
  // the side that comes towards the viewer is brighter and bluer, the other one redder
  float beam = -d.x / max(r, 1.0);
  float heat = pow(1.0 - x, 1.7) * (0.32 + 0.36 * streaks + 0.42 * smoothstep(0.35, 0.85, clumps));
  heat = heat * (1.0 + 0.35 * beam) + (feeding() * 0.4 + uHover * 0.1) * sq(1.0 - x);
  // it falls into the hole from its inner edge
  heat *= smoothstep(inner * 0.75, inner, r) * mix(0.3, 1.0, awake());
  // a clean edge where the gas ends, only its color is dithered
  float alpha = step(0.07, heat);
  heat = posterize(heat, 7.0, g);

  vec3 color = diskRamp(heat);
  color = mix(color, vec3(0.6, 0.8, 1.0) * (0.45 + 0.6 * heat), max(beam, 0.0) * 0.45 * smoothstep(0.3, 0.8, heat));
  color = mix(color, deepen(color) * 1.3, max(-beam, 0.0) * 0.4);
  // each card has its own: the gas leans on the colors of the sprite
  color = mix(color, uTintA * (0.35 + 0.8 * heat), 0.18);
  return vec4(color * alpha, alpha);
}

// where the light seen at p comes from: bent around the hole, dragged along its spin, shaken by each surge
vec2 bend(vec2 p) {
  vec3 h = hole();
  vec2 q = p - h.xy;
  float r = max(length(q), 0.001);
  // only around the hole: the borders and the text of the card stay where they are
  float fade = smoothstep(h.z * 2.9, h.z * 1.15, r);
  float einstein = h.z * (1.32 + 0.18 * uHover);
  float pull = einstein * einstein / r * fade;
  float since = min(uPulse, feedAge());
  float front = r - since * 110.0;
  float wave = sin(front * 0.5) * exp(-sq(front / 12.0)) * exp(-since * 1.4) * 3.5 * awake();
  vec2 q2 = q - q / r * (pull - wave);
  return h.xy + lean(q2, -1.05 * sq(h.z / r) * fade);
}

// matter falling into the hole along the disk, each piece followed by its tail. side: 1 in front, -1 behind
vec4 infall(vec2 g, vec3 h, float side) {
  vec4 result = vec4(0.0);
  float inner = diskInner(h);
  float outer = diskOuter(h);
  for (float k = 0.0; k < 5.0; k++) {
    vec2 rnd = hash2(vec2(k * 5.1 + uSeed * 23.0, 3.7));
    float life = uSwirl * (0.09 + 0.05 * rnd.y) + rnd.x * 3.0 + k * 0.37;
    float start = hash(vec2(floor(life), k + uSeed * 9.0)) * TAU;
    life = fract(life);
    for (float j = 0.0; j < 4.0; j++) {
      float l = life - j * 0.022;
      if (l < 0.0) break;
      // faster and faster as it falls
      float rd = mix(outer, inner * 0.85, l * l);
      float phi = start - (l * 1.4 + l * l * l * 3.0) * TAU;
      vec2 dp = vec2(cos(phi), sin(phi)) * rd;
      if (dp.y * side < 0.0) continue;
      vec2 at = h.xy + fromDisk(dp);
      if (side < 0.0 && length(at - h.xy) < h.z) continue;
      vec2 d = abs(g - (floor(at) + 0.5));
      float lit = step(max(d.x, d.y), 0.5) * (1.0 - j * 0.24) * step(0.06, life);
      vec3 color = mix(diskRamp(0.9 - j * 0.15 + l * 0.1), vec3(0.75, 0.9, 1.0), smoothstep(0.75, 0.95, l));
      result = max(result, vec4(color * lit, lit));
    }
  }
  return result * awake();
}

// what it draws behind the sprite, premultiplied: the far half of its disk, the light of it bent over the hole,
// the hole itself, the ring of light around it, its jets
vec4 singularityBack(vec2 g) {
  vec3 h = hole();
  vec2 q = g - h.xy;
  float r = length(q);
  float inner = diskInner(h);
  float outer = diskOuter(h);
  vec2 tilt = diskTilt();
  vec2 ql = lean(q, tilt.y);
  // 1 above the hole, -1 under it
  float up = -ql.y / max(r, 1.0);
  vec4 result = vec4(0.0);
  if (r > outer + 110.0) return result;

  // the far half of the disk, seen as it is
  vec2 d = toDisk(q);
  if (d.y < 0.0) result = gas(d, h, g);

  // and seen again over the hole, its light bent around it. A thinner image of it hugs the hole from under
  float band = h.z * (up > 0.0 ? mix(0.14, 0.74, up) : mix(0.14, 0.3, -up));
  float across = (r - h.z * 1.06) / band;
  if (across >= 0.0 && across <= 1.0) {
    float phi = atan(-abs(ql.y), ql.x);
    vec4 arc = gas(vec2(cos(phi), sin(phi)) * mix(inner, outer, across), h, g) * (up > 0.0 ? 1.0 : 0.65);
    result = arc + result * (1.0 - arc.a);
  }

  // the hole: not even the light gets out of it
  float shadow = step(r, h.z);
  vec3 depth = mix(vec3(0.0), vec3(0.09, 0.02, 0.13), step(h.z - 1.0, r));
  result = mix(result, vec4(depth, 1.0), shadow * mix(0.7, 1.0, awake()));

  // the light that turns around it before escaping: a thin ring, hotter on the side that comes towards the viewer
  float beam = -ql.x / max(r, 1.0);
  float ring = step(h.z, r) * step(r, h.z + 1.0) + 0.45 * step(h.z + 1.0, r) * step(r, h.z + 2.0);
  float shine = (0.7 + 0.25 * beam + 0.2 * up) * (0.8 + 0.5 * uHover + 1.6 * feeding()) * awake();
  vec3 ringColor = mix(diskRamp(0.88), vec3(0.8, 0.92, 1.0), max(beam, 0.0) * 0.6);
  result.rgb += ringColor * ring * shine;
  result.a = max(result.a, min(ring * shine, 1.0));

  // the jets: when it feeds, what it can't swallow is thrown out of its poles, much further upwards than downwards
  float since = min(feedAge(), uPulse);
  float power = awake() * uMotion * max(exp(-feedAge() * 1.5), 1.4 * exp(-uPulse * 1.1));
  vec2 axis = lean(vec2(0.0, -1.0), -tilt.y);
  float along = dot(q, axis);
  float side = dot(q, vec2(-axis.y, axis.x));
  float s = abs(along) - h.z * 0.8;
  if (power > 0.15 && s > 0.0) {
    // it shoots out, widens as it goes, and thins out until it is gone: it never fades to a ghost of itself
    float range = (along > 0.0 ? 240.0 : 26.0) * min(since * 2.4, 1.0);
    float width = floor(s * 0.015 + power * 1.6 + 0.2);
    float off = abs(side);
    float reached = step(s, range) * step(1.5, s);
    // a white core, a blue sheath around it, and brighter knots running along it
    float core = step(off, width - 0.5) * reached;
    float sheath = step(off, width + 1.0) * reached * step(0.3, power);
    float knot = step(0.6, fract(s / 11.0 - since * 4.0 + uSeed));
    vec3 jet = mix(mix(vec3(0.36, 0.5, 1.0), uTintB, 0.25), vec3(0.85, 0.92, 1.0), core);
    jet = mix(jet, vec3(1.0), core * knot);
    float alpha = max(core, sheath * 0.7);
    result.rgb = result.rgb * (1.0 - alpha) + jet * alpha;
    result.a = result.a + alpha * (1.0 - result.a);
  }

  vec4 bits = infall(g, h, -1.0);
  return bits + result * (1.0 - bits.a);
}

// what it draws in front of the sprite, premultiplied: the near half of its disk
vec4 singularityFront(vec2 g) {
  vec3 h = hole();
  vec2 d = toDisk(g - h.xy);
  vec4 result = d.y >= 0.0 ? gas(d, h, g) : vec4(0.0);
  vec4 bits = infall(g, h, 1.0);
  return bits + result * (1.0 - bits.a);
}
`;

export const BACK_SHADER = /* glsl */ `${COMMON}

uniform sampler2D uFrame;     // the card frame
uniform sampler2D uGoldFrame; // the frame to find the gold lines on, when they are not golden on the one above
uniform vec2 uLattice;        // a crossing of the argyle painted on the frame
uniform vec4 uBanner;         // left, right, top, and where its point starts
uniform vec4 uText;           // position and size of the text of the card, if any
uniform float uFlames;        // 1 when the sprite burns, 0 otherwise
uniform float uDiamonds;      // 1 when the argyle is cut in crystal, 0 when it stays as it is painted

vec4 frameAt(vec2 p) {
  if (any(lessThan(p, vec2(0.0))) || any(greaterThanEqual(p, uCard))) return vec4(0.0);
  return texelFetch(uFrame, ivec2(p), 0);
}

// 1 on the bright gold lines, about a half on the bronze ones, 0 elsewhere
float goldAt(vec2 p) {
  if (any(lessThan(p, vec2(0.0))) || any(greaterThanEqual(p, uCard))) return 0.0;
  vec4 c = texelFetch(uGoldFrame, ivec2(p), 0);
  // gold and bronze are orange to yellow, their green is well above their blue:
  // a red, crimson or pink frame has as little green as blue, and it is not gold
  float hue = (c.g - c.b) / max(c.r - c.b, 1e-3);
  return c.a * smoothstep(0.1, 0.38, c.r - c.b) * smoothstep(0.02, 0.15, hue);
}

vec3 goldRamp(float v) {
  const vec3 umber = vec3(0.30, 0.15, 0.17);
  const vec3 bronze = vec3(0.60, 0.36, 0.22);
  const vec3 gold = vec3(0.92, 0.64, 0.28);
  const vec3 pale = vec3(1.00, 0.89, 0.55);
  vec3 c = mix(umber, bronze, smoothstep(0.0, 0.3, v));
  c = mix(c, gold, smoothstep(0.25, 0.55, v));
  c = mix(c, pale, smoothstep(0.55, 0.85, v));
  return mix(c, vec3(1.0, 0.99, 0.94), smoothstep(0.85, 1.1, v));
}

// 1 inside of the banner, which ends in a point at the bottom
float bannerAt(vec2 p) {
  float middle = (uBanner.x + uBanner.y) * 0.5;
  float bottom = uBanner.w + (middle - uBanner.x - abs(p.x - middle)) * 0.48;
  return step(uBanner.x, p.x) * step(p.x, uBanner.y) * step(uBanner.z, p.y) * step(p.y, bottom);
}

float nebula(vec2 p) {
  float warp = noise(p * 1.3 + uTime * 0.12);
  float n = noise(p + warp * 1.6 + vec2(0.0, uTime * 0.16));
  return n * 0.65 + noise(p * 2.3 - warp * 2.0 - uTime * 0.09) * 0.35;
}

// the bolt falling on the sprite, from above the card
vec2 skyBolt(vec2 p) {
  vec2 last = lastStrike();
  vec2 lightning = vec2(0.0);
  if (last.x > 0.4) return lightning;
  float top = -32.0;
  float power = (1.0 - last.x / 0.4) * step(p.y, uBody.y) * smoothstep(top, top + 14.0, p.y);
  float seed = last.y * 3.1 + floor(last.x * 12.0) * 5.3 + uSeed * 61.0;
  float fall = uBody.y - p.y;
  float lean = (hash(vec2(last.y, uSeed * 13.0)) - 0.5) * 0.7;
  // each one starts from the main one, lower and lower, and goes its own way
  for (float i = 0.0; i < 3.0; i++) {
    float start = i * 24.0;
    if (fall < start) break;
    vec2 shape = bolt(fall, seed, seed);
    float x = uBody.x + fall * lean + shape.x * 1.7 * smoothstep(0.0, 12.0, fall);
    float slope = shape.y * 1.7;
    if (i > 0.0) {
      float away = fall - start;
      vec2 own = bolt(away, seed + i * 11.0, seed + i * 11.0);
      float aside = (i > 1.5 ? -0.8 : 0.8);
      x += aside * away + own.x * smoothstep(0.0, 8.0, away);
      slope += own.y;
    }
    float d = abs(p.x - x) / sqrt(1.0 + sq(slope));
    strike(lightning, d, i > 0.0 ? 0.7 : 1.7, i > 0.0 ? power * 0.75 * smoothstep(40.0, 10.0, fall - start) : power * 1.3);
  }
  return lightning * current();
}

void main() {
  vec2 p = platePosition();
  vec2 g = floor(p) + 0.5;
  vec2 center = uCard * 0.5;
  // the foil is calmer behind a text
  vec2 inText = step(uText.xy, g) * step(g, uText.xy + uText.zw);
  float calm = 1.0 - 0.6 * inText.x * inText.y;

  vec3 L = normalize(vec3(uLight.xy * 1.3, 0.8));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float strength = uLight.z * uEnergy;
  float ring = surge(g) * uEnergy * calm;
  float band = sweep(g, 11.0) * uEnergy * calm;

  // x: how hot it is, y: its glow
  vec2 lightning = vec2(0.0);
  if (uLightning > 0.5) {
    ring += thunder(g) * calm;
    lightning = heat(arcs(g, -1.0) * 0.85 + skyBolt(g), g);
  }
  float hot = smoothstep(0.0, 0.3, lightning.x);

  // where the card is seen from here: bent around the singularity, when there is one.
  // What is drawn on the card is looked up there, the dithering stays on the grid of the screen
  vec4 frame = frameAt(g);
  vec2 w = g;
  if (uSingularity > 0.5 && frame.a >= 0.5) {
    vec2 bent = bend(g);
    vec4 seen = frameAt(bent);
    if (seen.a >= 0.5) {
      w = bent;
      frame = seen;
    }
  }

  vec2 toHeart = w - uHeart;
  float reach = length(toHeart);
  float angle = atan(toHeart.y, toHeart.x);
  // the rays curl into the singularity
  float twist = uSingularity * (log(max(reach, 2.0)) * 2.6 - uSwirl * 0.45);

  // rays turning behind the sprite
  float rays = 0.5 + 0.5 * sin((angle + twist) * 7.0 + uTime * 0.35 + 1.6 * sin(angle * 3.0 - uTime * 0.27 + uSeed * TAU));
  rays *= 0.5 + 0.5 * sin(angle * 11.0 - uTime * 0.5);
  rays = rays * rays;

  // the sprite burns with a cold fire: its silhouette, smeared upwards and eaten by noise
  float lick = noise(vec2(g.x * 0.13 + uSeed * 40.0, g.y * 0.09 + uTime * 1.5));
  float bite = noise(vec2(g.x * 0.21 - uSeed * 17.0, g.y * 0.14 + uTime * 2.3));
  vec2 f = g + vec2((lick - 0.5) * 7.0, 0.0);
  float fire = max(
    silhouette(f, 2.2) * 1.05,
    max(silhouette(f + vec2(0.0, 6.0), 2.8) * 0.95, silhouette(f + vec2(0.0, 13.0), 3.2) * 0.8)
  );
  fire = smoothstep(0.34, 0.95, fire + (bite - 0.5) * 0.8 * smoothstep(0.02, 0.25, fire)) * (0.8 + 0.2 * uHover + ring * 0.8)
    * smoothstep(0.15, 0.8, uEnergy) * uFlames; // no ember left on a dormant card
  fire = posterize(fire, 4.0, g);
  vec3 fireColor = mix(deepen(uTintA), uTintA, smoothstep(0.25, 0.6, fire));
  fireColor = mix(fireColor, mix(uTintA, vec3(1.0), 0.75), smoothstep(0.65, 1.0, fire));
  // a flame is opaque, it is its color that fades
  fire = smoothstep(0.0, 0.4, fire);

  // ---- outside of the card: what leaks out of it
  if (frame.a < 0.5) {
    vec2 d2 = abs(g - center) - center + 3.0;
    float d = length(max(d2, 0.0)) - 3.0;
    float halo = exp(-max(d, 0.0) * 0.21) * (0.1 + 0.22 * max(uLight.z - 0.55, 0.0) + 0.5 * uHover + ring * 1.2);
    halo *= (0.55 + 0.45 * rays) * uEnergy;
    vec3 color = prism(angle / TAU + uTime * 0.05 + uSeed) * halo;
    float alpha = halo;
    float flame = fire * 0.92;
    color = color * (1.0 - flame) + fireColor * flame;
    alpha = alpha * (1.0 - flame) + flame;
    if (uSingularity > 0.5) {
      vec4 singularity = singularityBack(g);
      color = color * (1.0 - singularity.a) + singularity.rgb;
      alpha = alpha * (1.0 - singularity.a) + singularity.a;
    }
    float glow = max(lightning.y, hot);
    color = mix(color + electric(g) * lightning.y * 0.8, boltColor(lightning.x, g), hot);
    alpha = alpha * (1.0 - glow) + glow;
    fragColor = vec4(color, alpha);
    return;
  }

  vec3 color = frame.rgb;
  float gold = goldAt(w);
  float banner = bannerAt(w) * (1.0 - step(0.2, gold));
  float shade = silhouette(g + normalize(uLight.xy + 1e-4) * (3.0 + 4.0 * uHover) + vec2(0.0, -2.0), 1.6);

  // ---- the banner: the argyle of the frame, cut in crystal over a deep nebula
  if (banner > 0.5) {
    // the lattice of the painted argyle, whose diamonds are 16px wide
    vec2 q = w - uLattice;
    vec2 lattice = vec2(q.x + q.y, q.x - q.y) / 16.0;
    vec2 cell = floor(lattice);
    vec2 local = fract(lattice) - 0.5;
    vec2 gem = hash2(cell + 3.0 + floor(uSeed * 50.0));

    // each diamond is a gem: a flat table in the middle, four bevels around it
    float table = step(max(abs(local.x), abs(local.y)), 0.25);
    vec2 side = abs(local.x) > abs(local.y) ? vec2(sign(local.x), 0.0) : vec2(0.0, sign(local.y));
    vec2 bevel = (side.x * vec2(1.0, 1.0) + side.y * vec2(1.0, -1.0)) * 0.7071 * (1.0 - table);
    // without the diamonds, there is a single flat pane in front of the nebula
    bevel *= uDiamonds;
    vec3 n = normalize(vec3(bevel * 0.62 + (gem - 0.5) * 0.6 * uDiamonds, 1.0));

    // the painted diamond is seen through the gem
    float diffuse = dot(bevel, L.xy);
    color *= mix(1.0, max(1.1 + 1.1 * diffuse, 0.7), uEnergy);

    // the nebula is refracted by each facet, so it breaks along their edges, and sits far behind them
    vec2 depth = w * 0.05 + n.xy * 0.85 + uLight.xy * (0.25 + 0.35 * uHover) + uSeed * 30.0;
    float cloud = nebula(depth);
    vec3 cloudColor = mix(deepen(uTintB), mix(deepen(uTintA), uTintA, 0.4), smoothstep(0.45, 0.85, cloud)) * 1.25;
    // the deep space the singularity opens onto
    cloudColor = mix(cloudColor, mix(vec3(0.2, 0.08, 0.42), vec3(0.55, 0.3, 0.95), smoothstep(0.5, 0.9, cloud)), 0.6 * uSingularity);
    // dark behind the sprite, so it always stands out
    float modesty = 1.0 - uBrilliance;
    float vault = smoothstep(4.0, 44.0 + 24.0 * modesty, length(toHeart * vec2(1.0, 0.85)));
    color *= mix(1.0, 0.62 + 0.38 * vault, uEnergy);
    // and darker all around its silhouette
    float hug = modesty * smoothstep(0.02, 0.45, silhouette(g, 3.5)) * uEnergy;
    color *= 1.0 - 1.1 * hug;
    color += cloudColor * posterize(smoothstep(0.42, 0.95, cloud), 8.0, g) * (0.3 + 0.3 * strength) * (0.35 + 0.65 * vault) * mix(0.35, 1.0, uBrilliance) * uEnergy;

    // rays turning behind the sprite
    color += mix(uTintA, vec3(1.0), 0.25) * posterize(rays * smoothstep(56.0, 12.0, reach), 6.0, g) * 0.2 * uEnergy;

    if (uDiamonds > 0.5) {
      // the light caught by the facets
      float catching = pow(max(dot(n, H), 0.0), 34.0);
      float flare = catching * catching * 0.35 + catching * (0.38 + 0.75 * strength);
      flare += (band * 0.9 + ring * 1.3) * (0.35 + 0.65 * gem.x);
      flare *= (0.5 + 0.5 * vault) * (1.0 - hug);
      // fewer gems catch the light at once
      flare *= mix(smoothstep(0.35, 1.0, fract(gem.x * 7.0 + uTime * 0.05)), 1.0, uBrilliance);
      // neighbouring gems never share the same color
      float hue = dot(n.xy, L.xy) * 0.8 + gem.y * 0.9 + (w.x + w.y) * 0.004 + uTime * 0.035;
      vec3 fireOfGem = holo(hue);
      // even away from the light, crystal is never colorless
      float ambient = (0.15 + 0.1 * diffuse + 0.1 * table) * (0.5 + 0.5 * vault) * (0.55 + 0.9 * gem.x)
        * mix(0.7, 1.0, uBrilliance) * (1.0 - hug);
      color += fireOfGem * ambient * uEnergy;
      color += fireOfGem * posterize(flare, 8.0, g) * uEnergy;
      // the facet facing the light flashes white for an instant
      color += vec3(1.0, 0.97, 1.0) * smoothstep(0.9, 1.0, catching * (0.8 + 0.3 * gem.x)) * 0.28 * strength * uBrilliance;
      // ridges between gems
      float ridge = 1.0 - smoothstep(0.0, 0.07, min(0.5 - abs(local.x), 0.5 - abs(local.y)));
      color += fireOfGem * ridge * (0.1 + 0.3 * flare) * uEnergy;
    } else {
      // only the sweeps and the surges shine on the pane
      color += prism((w.x + w.y * 0.6) * 0.012 - uLight.x * 0.4 + uTime * 0.04)
        * posterize((band * 0.45 + ring * 0.8) * (1.0 - hug), 8.0, g);
    }

    // the sprite floats above the crystal and casts its shadow on it
    color *= 1.0 - 0.6 * shade * uEnergy;
  } else if (gold < 0.2 && luma(frame.rgb) > 0.07) {
    // ---- around the banner: brushed metal, its streaks follow the light
    float streak = noise(vec2(w.x * 0.07 + w.y * 0.9, 3.0)) * 0.5 + 0.5;
    float brushed = pow(0.5 + 0.5 * cos((w.x - center.x) * 0.07 - uLight.x * 2.6 + (w.y - center.y) * 0.03), 5.0);
    color += prism(w.x * 0.011 + w.y * 0.02 - uLight.x * 0.35 + uTime * 0.03)
      * posterize(brushed * streak * (0.2 + 0.3 * strength) * calm + (band + ring) * 0.35, 12.0, g) * 0.5 * uEnergy;
    color *= 1.0 - 0.45 * shade * uEnergy;
  }

  color = mix(color, fireColor, fire * (gold > 0.2 ? 0.3 : 0.75));

  // ---- the gold lines are molten, two sparks of light chase each other along them
  float turn = fract(atan((w.y - center.y) * uCard.x / uCard.y, w.x - center.x) / TAU + 0.5);
  float behind = min(fract(uTime * 0.13 + uSeed - turn), fract(uTime * 0.13 + uSeed + 0.5 - turn));
  // a long tail behind, a short glow ahead
  float comet = max(exp(-behind * 17.0), exp(-(0.5 - behind) * 70.0)) * uEnergy;

  if (gold > 0.2) {
    float flow = noise(vec2(w.x * 0.06 + uTime * 0.25, w.y * 0.06 - uTime * 0.2));
    float wave = 0.5 + 0.5 * sin(w.x * 0.085 + w.y * 0.11 - uTime * 0.8 - uLight.x * 3.2 - uLight.y * 2.2 + flow * 4.0);
    float heat = gold * 0.36 + (pow(wave, 3.0) * (0.3 + 0.35 * strength) + comet * 0.95) * calm * calm + band * 0.45 + ring * 0.8;
    heat = posterize(heat / 1.2, 9.0, g) * 1.2;
    vec3 metal = goldRamp(heat);
    metal = mix(metal, prism(turn * 2.0 + uTime * 0.1), smoothstep(0.45, 0.9, pow(wave, 3.0)) * 0.3 * strength);
    color = mix(frame.rgb, metal, uEnergy);
  } else {
    // the gold spills its light on the pixels around it
    float spill = 0.0;
    for (int y = -2; y <= 2; y++) {
      for (int x = -2; x <= 2; x++) {
        spill += goldAt(w + vec2(x, y)) / (1.5 + float(x * x + y * y));
      }
    }
    color += mix(vec3(1.0, 0.72, 0.3), prism(turn * 2.0 + uTime * 0.1), 0.35) * spill
      * (comet * 0.42 + (band + ring) * 0.16 + 0.025 * strength);
  }

  // ---- the card has a thickness: its edge catches the light too
  vec2 outward = normalize((g - center) / uCard);
  vec2 border = min(g, uCard - g);
  float rim = min(border.x, border.y) < 1.0 || frameAt(g + sign(g - center)).a < 0.5 ? 1.0 : 0.0;
  float facing = max(dot(outward, uLight.xy), 0.0);
  color += prism(turn + uTime * 0.06) * rim * (0.1 + facing * 0.85 * strength + ring + band * 0.5) * uEnergy;

  if (uSingularity > 0.5) {
    vec4 singularity = singularityBack(g);
    color = color * (1.0 - singularity.a) + singularity.rgb;
  }

  color += electric(g) * (lightning.y * 0.75 + flash() * banner * 0.45 * (0.5 + rays));
  color = mix(color, boltColor(lightning.x, g), hot);

  fragColor = vec4(color, 1.0);
}
`;

export const FRONT_SHADER = /* glsl */ `${COMMON}

uniform vec4 uKeepClear[4]; // position and size of what must stay readable: the stats, the text...

vec4 texel(ivec2 t) {
  if (any(lessThan(t, ivec2(0))) || any(greaterThanEqual(t, textureSize(uSprite, 0)))) return vec4(0.0);
  return texelFetch(uSprite, t, 0);
}
float height(ivec2 t) {
  vec4 c = texel(t);
  return c.a * 0.35 + luma(c.rgb) * 1.1;
}

// nothing flies in front of the stats and the text. It is 1 from this far from them
float clearance(vec2 p, float margin) {
  float clear = 1.0;
  for (int i = 0; i < 4; i++) {
    vec4 rect = uKeepClear[i];
    if (rect.z < 1.0) continue;
    float outside = length(max(max(rect.xy - p, p - rect.xy - rect.zw), 0.0));
    clear = min(clear, smoothstep(0.0, margin, outside));
  }
  return clear;
}

// four pointed stars, one art pixel thick, blinking here and there
float stars(vec2 g, float size, float rate) {
  vec2 cell = floor(g / size);
  float offset = hash(cell + uSeed * 91.0);
  float life = uTime * rate + offset * 7.0;
  float epoch = floor(life);
  vec2 rnd = hash2(cell * 3.1 + epoch * 13.7 + uSeed * 57.0);
  if (hash(cell + epoch * 5.3) > 0.2 + 0.2 * uHover) return 0.0;
  vec2 position = floor(cell * size + 4.0 + rnd * (size - 8.0)) + 0.5;
  float swell = sin(fract(life) * 3.14159);
  float arm = floor(swell * (0.9 + 3.2 * rnd.x * rnd.x) + 0.3);
  vec2 d = abs(g - position);
  float onCross = step(min(d.x, d.y), 0.1) * step(max(d.x, d.y), arm);
  return onCross * mix(1.0, 0.35, max(d.x, d.y) / max(arm + 1.0, 1.0)) * swell;
}

void main() {
  vec2 p = platePosition();
  vec2 g = floor(p) + 0.5;
  float scale = uSpriteRect.z / float(textureSize(uSprite, 0).x);
  ivec2 t = ivec2(floor((p - uSpriteRect.xy) / scale));

  vec3 L = normalize(vec3(uLight.xy * 1.3, 0.65));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float strength = uLight.z * uEnergy;
  float ring = surge(g) * uEnergy;
  float band = sweep(g, 7.0) * uEnergy;
  // 8 way direction towards the light
  vec2 toLight = normalize(uLight.xy + 1e-4);
  ivec2 o = ivec2(round(toLight));

  vec4 s = texel(t);
  vec4 result = vec4(0.0);

  if (s.a > 0.5) {
    vec3 color = s.rgb / s.a;
    float l = luma(color);
    color = mix(vec3(l), color, 1.0 + 0.16 * uEnergy);

    // the sprite is embossed: its own shading gives it a relief
    vec2 slope = vec2(
      height(t - ivec2(1, 0)) - height(t + ivec2(1, 0)),
      height(t - ivec2(0, 1)) - height(t + ivec2(0, 1))
    );
    vec3 n = normalize(vec3(slope * 1.5, 0.75));
    float spec = pow(max(dot(n, H), 0.0), 14.0);
    vec3 sheen = prism((g.x + g.y * 0.6) * 0.014 - uLight.x * 0.55 + uLight.y * 0.25 + uTime * 0.05);

    color *= 1.0 + (dot(slope, L.xy) * 0.55) * strength;
    color += sheen * spec * (0.12 + l * 0.75) * 0.55 * strength * mix(0.45, 1.0, uBrilliance);
    color += mix(sheen, vec3(1.0), 0.35) * (band * 0.75 + ring * 0.9) * (0.22 + l);

    // the dark outline turns into a rim of light on the side of the light, and takes the sprite's color on the other
    float lit = 1.0 - texel(t + o).a;
    float lee = 1.0 - texel(t - o).a;
    vec3 rimColor = mix(prism((g.x - g.y) * 0.011 + uTime * 0.08), vec3(1.0), 0.35);
    color = mix(color, deepen(uTintB) * 0.9, lee * (1.0 - lit) * 0.65 * uEnergy);
    color = mix(color, rimColor, lit * clamp(0.45 + 0.5 * strength + ring, 0.0, 1.0) * uEnergy);
    result = vec4(color, 1.0);
  } else {
    // the projection drifts apart when the card is stirred: a cyan ghost on one side, a magenta one on the other
    float split = clamp(uHover * 0.55 + ring * 1.2, 0.0, 1.0) * uEnergy;
    if (split > 0.01) {
      ivec2 shift = ivec2(round(toLight * (1.0 + ring * 2.0)));
      float cyan = texel(t + shift * 2).a;
      float magenta = texel(t - shift * 2).a;
      vec3 ghost = vec3(0.2, 0.9, 1.0) * cyan + vec3(1.0, 0.2, 0.75) * magenta;
      float alpha = clamp(cyan + magenta, 0.0, 1.0) * split * (mod(g.y, 2.0) < 1.0 ? 0.62 : 0.4);
      result = vec4(min(ghost, 1.0) * alpha, alpha);
    }
  }

  float clear = clearance(g, 0.5) * uEnergy;

  // the singularity: the sprite stands against its light, then the near half of its disk crosses in front of it
  vec3 h = hole();
  if (uSingularity > 0.5) {
    if (s.a > 0.5) {
      float outline = 1.0 - min(
        min(texel(t + ivec2(1, 0)).a, texel(t - ivec2(1, 0)).a),
        min(texel(t + ivec2(0, 1)).a, texel(t - ivec2(0, 1)).a)
      );
      float backlit = smoothstep(h.z * 3.2, h.z * 0.9, length(g - h.xy))
        * (0.5 + 0.3 * uHover + 0.8 * feeding()) * awake();
      // the side coming towards the viewer is bluer, as is the disk
      vec3 glow = mix(diskRamp(0.82), vec3(0.72, 0.88, 1.0), step(g.x, h.x) * 0.55);
      result.rgb = mix(result.rgb, glow, min(outline * backlit, 1.0));
    }
    // away from the stats. Over the sprite, which must stay readable, only its hottest streaks are seen
    vec4 disk = singularityFront(g) * clearance(g, 6.0);
    if (s.a > 0.5) disk *= step(0.62, luma(disk.rgb));
    result = disk + result * (1.0 - disk.a);
  }
  // nothing shines out of the hole
  float swallowed = uSingularity * step(length(g - h.xy), h.z + 0.5);

  if (uLightning > 0.5) {
    vec2 lightning = heat(arcs(g, 1.0) * clearance(g, 9.0), g);
    if (s.a > 0.5) {
      // the sprite stands against the light of the strike, then sparks crawl along its outline
      float outline = 1.0 - min(
        min(texel(t + ivec2(1, 0)).a, texel(t - ivec2(1, 0)).a),
        min(texel(t + ivec2(0, 1)).a, texel(t - ivec2(0, 1)).a)
      );
      float crawl = step(0.72, noise(g * 0.16 + vec2(floor(uTime * CRACKLE) * 3.7, uSeed * 29.0)));
      result.rgb *= 1.0 - 0.45 * flash();
      result.rgb = mix(result.rgb, mix(electric(g), vec3(1.0), 0.5), outline * crawl * 0.75 * (1.0 - flash()) * current());
      result.rgb += electric(g) * lightning.y * 0.28;
      // and stays readable behind the arcs: they are not as hot over it
      lightning.x *= 0.78;
    } else {
      result.rgb += electric(g) * lightning.y * 0.7 * (1.0 - result.a);
      result.a += lightning.y * 0.7 * (1.0 - result.a);
    }
    float hot = smoothstep(0.0, 0.3, lightning.x);
    result = mix(result, vec4(boltColor(lightning.x, g), 1.0), hot);
  }

  // stars on the card
  vec2 inCard = step(3.0, g) * step(g, uCard - 3.0);
  float onCard = inCard.x * inCard.y;
  // fewer of them on the sprite, which must stay readable. Around the singularity, their light is bent
  vec2 sky = uSingularity > 0.5 ? bend(g) : g;
  float star = max(stars(sky, 16.0, 0.55), stars(sky + 8.0, 23.0, 0.4)) * onCard * clear * (s.a > 0.5 ? 0.35 : 1.0)
    * (1.0 - swallowed);
  vec3 starColor = mix(prism(g.x * 0.02 + uTime * 0.1), vec3(1.0), 0.7);
  star = min(star * (0.8 + 0.5 * strength), 1.0);
  result.rgb = mix(result.rgb, starColor, star);
  result.a = mix(result.a, 1.0, star);

  // motes rising from the card, and out of it
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    vec2 rnd = hash2(vec2(k * 7.3, uSeed * 83.0));
    float life = fract(uTime * (0.1 + 0.1 * rnd.y) + rnd.x + k * 0.37);
    vec2 mote = vec2(
      8.0 + fract(rnd.x * 7.7 + k * 0.618) * (uCard.x - 16.0) + sin(uTime * 1.3 + k * 2.0) * 4.0,
      uCard.y - 5.0 - life * (uCard.y + 3.0 + 18.0 * uHover)
    );
    vec2 d = abs(g - (floor(mote) + 0.5));
    float radius = rnd.y > 0.6 ? 1.1 : 0.5;
    float lit = step(d.x + d.y, radius) * mix(1.0, 0.45, step(0.5, d.x + d.y));
    lit *= smoothstep(0.0, 0.15, life) * smoothstep(1.0, 0.6, life) * clear * (0.5 + 0.5 * uHover) * (1.0 - swallowed);
    vec3 moteColor = mix(prism(k * 0.17 + life), vec3(1.0), 0.45);
    result.rgb = mix(result.rgb, moteColor, lit);
    result.a = mix(result.a, 1.0, lit);
  }

  fragColor = result;
}
`;
