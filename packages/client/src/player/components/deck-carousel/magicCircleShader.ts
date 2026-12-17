export const VERTEX_SHADER = /* glsl */ `
attribute vec2 aPosition;
varying vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/**
 * The magic circle under the deck carousel, drawn on the floor of the ring.
 * The bottom of the texture is the front of the ring, the side of the viewer.
 * Angles are 0 at the front and grow to the right, like the decks' angles in DeckCarousel.
 */
export const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform float uTime;
// how far the ring has turned, in radians: the runes and sockets turn with the decks
uniform float uRotation;
// angle between two decks
uniform float uStep;
// radius where the decks stand, 1 being the edge of the texture
uniform float uDeckRadius;
// 0 when the ring stands still, 1 when it turns fast
uniform float uEnergy;
// seconds since a deck was selected
uniform float uPulse;
// seconds since a deck came to the front
uniform float uFocus;
// seconds since the circle started lighting up, negative before
uniform float uIntro;
uniform vec3 uGold;
uniform vec3 uCyan;

#define PI 3.14159265
#define TAU 6.28318531

float hash11(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

// value noise, repeating every period cells along x, so it can wrap around the circle
float noise(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, period);
  float x1 = mod(i.x + 1.0, period);
  return mix(
    mix(hash21(vec2(x0, i.y)), hash21(vec2(x1, i.y)), f.x),
    mix(hash21(vec2(x0, i.y + 1.0)), hash21(vec2(x1, i.y + 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p, 1000.0);
    p = p * 2.03 + vec2(17.1, 9.2);
    amplitude *= 0.5;
  }
  return value;
}

mat2 rotation(float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat2(c, -s, s, c);
}

// a line of half width w, d being the distance to its middle
float stroke(float d, float w) {
  return smoothstep(w, w * 0.2, abs(d));
}

// light around a line, fading with the distance
float halo(float d, float k) {
  return k / (abs(d) + k);
}

float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h);
}

// distance to the outline of a regular polygon with n sides, whose corners are at the given radius
float polygon(vec2 p, float n, float radius) {
  float angle = mod(atan(p.y, p.x) + PI / n, TAU / n) - PI / n;
  return length(p) * cos(angle) - radius * cos(PI / n);
}

// a glyph made of 4 strokes between the points of a 3x3 grid, uv in [0, 1]
float rune(vec2 uv, float seed) {
  float d = 1000.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float h1 = hash11(seed * 3.17 + fi * 1.31);
    float h2 = hash11(seed * 7.23 + fi * 2.77 + 0.5);
    vec2 a = vec2(floor(h1 * 3.0), floor(fract(h1 * 7.0) * 3.0)) * 0.5;
    vec2 b = vec2(floor(h2 * 3.0), floor(fract(h2 * 7.0) * 3.0)) * 0.5;
    d = min(d, segment(uv, a, b));
  }
  return d;
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  float t = uTime;
  // angle on the screen, 0 at the front
  float a = atan(p.x, -p.y);
  // angle on the ring, which turns with the decks
  float ra = a + uRotation;
  float R0 = uDeckRadius;
  float dMain = r - R0;
  float pulse = uPulse < 0.0 ? 0.0 : exp(-uPulse * 2.5);
  float focus = exp(-uFocus * 3.0);
  vec3 white = vec3(1.0);
  vec3 col = vec3(0.0);

  // dark ground, so the light reads on any background
  float shade = 0.5 * smoothstep(1.0, R0 + 0.08, r);

  // mist swirling inside the circle
  float mist = fbm(rotation(t * 0.04) * p * 3.0 + vec2(t * 0.07, -t * 0.05));
  float mistColor = fbm(rotation(-t * 0.03) * p * 5.0 - vec2(t * 0.05));
  col += mix(uCyan, uGold, mistColor) * pow(mist, 3.0) * 0.6 * smoothstep(R0 + 0.12, 0.0, r);

  // main ring, where the decks stand, with energy flowing along it
  vec2 around = vec2(cos(ra), sin(ra));
  float flow = fbm(around * 2.5 + vec2(t * 0.35, -t * 0.25));
  col += uGold * (stroke(dMain, 0.0035) * 1.4 + halo(dMain, 0.004) * (0.2 + 0.6 * flow));
  col += uGold * halo(dMain, 0.025) * 0.12 * (1.0 + 3.0 * pulse + 2.0 * uEnergy);

  // a second ring inside, with fine ticks between the two
  float rInner = R0 - 0.035;
  col += uGold * stroke(r - rInner, 0.002) * 0.7;
  float tickArc = (fract(ra / TAU * 144.0) - 0.5) / 144.0 * TAU * r;
  col += uGold * stroke(tickArc, 0.0018) * step(rInner, r) * step(r, R0) * 0.45;

  // band of runes outside the decks, drifting slowly
  float b0 = R0 + 0.035;
  float b1 = R0 + 0.115;
  col += uGold * (stroke(r - b0, 0.002) + stroke(r - b1, 0.0025)) * 0.8;
  col += uGold * stroke(r - (b1 + 0.022), 0.0015) * 0.45;
  if (r > b0 && r < b1) {
    float count = 64.0;
    float cells = (ra - t * 0.02) / TAU * count;
    float cell = mod(floor(cells), count);
    vec2 cellUv = vec2(fract(cells), (r - b0) / (b1 - b0));
    cellUv = (cellUv - 0.5) * vec2(1.6, 1.4) + 0.5;
    float d = rune(cellUv, cell + 1.0) * (b1 - b0) / 1.4;
    float flicker = 0.55 + 0.45 * sin(t * 1.7 + cell * 2.39);
    float glyph = stroke(d, 0.0024) + halo(d, 0.003) * 0.25;
    vec3 tint = mix(uGold, uCyan, 0.3 + 0.3 * sin(cell * 1.3));
    col += tint * glyph * flicker * (0.75 + 1.5 * pulse + uEnergy);
  }

  // sigil in the middle, turning against the ring
  vec2 q = rotation(-t * 0.06 + uRotation * 0.35) * p;
  float qr = length(q);
  float s = R0 * 0.58;
  float sigil = 0.0;
  sigil += stroke(polygon(q, 3.0, s), 0.0025);
  sigil += stroke(polygon(rotation(PI) * q, 3.0, s), 0.0025);
  sigil += stroke(qr - s, 0.0025);
  sigil += stroke(qr - s * 1.08, 0.0015) * 0.7;
  sigil += stroke(polygon(rotation(t * 0.12) * q, 6.0, s * 0.5), 0.002) * 0.8;
  sigil += stroke(qr - s * 0.28, 0.002);
  sigil += stroke(qr - s * 0.12, 0.003) * (0.6 + 0.4 * sin(t * 2.0));
  float qa = atan(q.y, q.x);
  sigil += stroke(sin(qa * 6.0) * qr, 0.002) * step(s * 0.5, qr) * step(qr, s) * 0.5;
  // small circles on the tips of the star
  float tipAngle = mod(qa + PI / 6.0, PI / 3.0) - PI / 6.0;
  vec2 tip = vec2(cos(tipAngle), sin(tipAngle)) * qr - vec2(s, 0.0);
  sigil += stroke(length(tip) - 0.02, 0.002) + exp(-dot(tip, tip) * 6000.0) * 0.8;
  vec3 sigilColor = mix(uGold, uCyan, 0.5 + 0.5 * sin(t * 0.5 + qr * 8.0));
  col += sigilColor * sigil * (0.45 + 0.2 * sin(t * 1.3) + pulse * 1.5);

  // two lights running around the main ring
  for (int i = 0; i < 2; i++) {
    float sweep = fract((a - t * 0.9) / TAU + float(i) * 0.5);
    // kept to the band of the ring: a halo's long tail would light a whole slice of the circle
    float band = halo(dMain, 0.006) * smoothstep(0.06, 0.0, abs(dMain));
    col += mix(uCyan, white, 0.3) * pow(sweep, 12.0) * band * 1.4;
  }

  // a socket under each deck
  float deckCells = ra / uStep;
  float deckArc = (fract(deckCells + 0.5) - 0.5) * uStep * R0;
  vec2 socket = vec2(deckArc, dMain);
  float socketLight = stroke(length(socket) - 0.03, 0.002) + stroke(length(socket) - 0.018, 0.0015) * 0.6;
  socketLight += exp(-dot(socket, socket) * 2500.0) * 0.6;
  col += uGold * socketLight * (0.8 + 0.4 * sin(t * 2.0 + floor(deckCells + 0.5)));

  // pool of light under the deck at the front
  vec2 front = p - vec2(0.0, -R0);
  vec2 poolShape = front * vec2(1.0, 1.6);
  col += uGold * exp(-dot(poolShape, poolShape) * 90.0) * (0.9 + 1.5 * focus + 1.2 * pulse);
  col += white * exp(-dot(front, front) * 900.0) * (0.4 + focus);

  // streaks along the ring while it turns
  float streaks = smoothstep(0.62, 1.0, noise(vec2(fract(ra / TAU) * 80.0, r * 90.0), 80.0));
  col += mix(uCyan, white, 0.3) * streaks * smoothstep(0.07, 0.0, abs(dMain)) * uEnergy * 1.8;

  // shockwave from the front deck when it is selected
  float wave = length(front) - uPulse * 1.3;
  float waveFade = uPulse < 0.0 ? 0.0 : exp(-uPulse * 2.2);
  col += mix(uGold, white, 0.4) * (stroke(wave, 0.006 + uPulse * 0.02) + halo(wave, 0.01) * 0.3) * waveFade;

  // twinkling stars
  vec2 grid = p * 34.0;
  vec2 id = floor(grid);
  float h = hash21(id);
  vec2 offset = vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5;
  float twinkle = pow(0.5 + 0.5 * sin(t * (1.5 + h * 3.0) + h * 40.0), 6.0);
  float star = smoothstep(0.12, 0.0, length(fract(grid) - 0.5 - offset * 0.6)) * step(0.88, h) * twinkle;
  col += mix(uCyan, white, 0.4) * star * smoothstep(b1 + 0.05, 0.0, r) * 0.9;

  // lights up from the center when the carousel appears, behind a rainbow wavefront
  float ignition = uIntro * 3.8;
  float reveal = smoothstep(r - 0.08, r, ignition);
  col *= reveal;
  shade *= reveal;
  vec3 rainbow = 0.5 + 0.5 * cos(TAU * (a / TAU + t * 0.2 + vec3(0.0, 0.33, 0.67)));
  float wavefront = r - ignition;
  float wavefrontFade = step(0.0, uIntro) * smoothstep(1.25, 0.7, ignition);
  col += mix(rainbow, white, 0.35) * (stroke(wavefront, 0.012) * 1.5 + halo(wavefront, 0.02) * 0.6) * wavefrontFade;

  // fades out at the edge of the texture
  float edge = smoothstep(1.0, 0.94, r);
  col *= edge;
  shade *= edge;

  col = 1.0 - exp(-col * 1.3);
  float alpha = clamp(shade + max(col.r, max(col.g, col.b)), 0.0, 1.0);
  // premultiplied: the light covers the dark ground
  gl_FragColor = vec4(col, alpha);
}
`;
