/**
 * Shaders of the foil small card.
 *
 * Everything is computed in "art pixels": the 97x81 grid the card frame is drawn on, y going down.
 * Anything with a shape (facets, gold, stars, flames) is snapped to that grid so the foil reads as
 * pixel art, only light falloffs are left smooth.
 *
 * Two plates are drawn per card:
 * - the back plate replaces the card frame: a cut crystal vault, molten gold lines, the sprite's aura
 * - the front plate relights the sprite, and holds what flies in front of it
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
uniform sampler2D uFrame;  // the card frame

const float TAU = 6.2831853;
const vec2 CARD = vec2(97.0, 81.0);
const vec2 CENTER = vec2(48.5, 40.5);
const vec2 HEART = vec2(48.5, 38.5);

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

// the surge: a ring of light running out from the heart of the card
float surge(vec2 p) {
  float r = length(p - HEART);
  return exp(-sq((r - uPulse * 130.0) / 10.0)) * exp(-uPulse * 1.8);
}

// every few seconds, a band of light crosses the card diagonally
float sweep(vec2 p, float width) {
  float cycle = fract(uTime / 6.5 + uSeed);
  float position = mix(-60.0, 240.0, smoothstep(0.0, 0.26, cycle));
  return exp(-sq((p.x + p.y * 0.7 - position) / width));
}
`;

export const BACK_SHADER = /* glsl */ `${COMMON}

vec4 frameAt(vec2 p) {
  if (any(lessThan(p, vec2(0.0))) || any(greaterThanEqual(p, CARD))) return vec4(0.0);
  return texelFetch(uFrame, ivec2(p), 0);
}

// 1 on the bright gold lines, about a half on the bronze ones, 0 elsewhere
float goldAt(vec2 p) {
  vec4 c = frameAt(p);
  return c.a * smoothstep(0.1, 0.38, c.r - c.b);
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
  float bottom = 53.5 + (32.5 - abs(p.x - 48.5)) * 0.477;
  return step(15.0, p.x) * step(p.x, 82.0) * step(7.0, p.y) * step(p.y, bottom);
}

float nebula(vec2 p) {
  float warp = noise(p * 1.3 + uTime * 0.12);
  float n = noise(p + warp * 1.6 + vec2(0.0, uTime * 0.16));
  return n * 0.65 + noise(p * 2.3 - warp * 2.0 - uTime * 0.09) * 0.35;
}

void main() {
  vec2 p = platePosition();
  vec2 g = floor(p) + 0.5;

  vec3 L = normalize(vec3(uLight.xy * 1.3, 0.8));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float strength = uLight.z * uEnergy;
  float ring = surge(g) * uEnergy;
  float band = sweep(g, 11.0) * uEnergy;

  vec2 toHeart = g - HEART;
  float reach = length(toHeart);
  float angle = atan(toHeart.y, toHeart.x);

  // rays turning behind the sprite
  float rays = 0.5 + 0.5 * sin(angle * 7.0 + uTime * 0.35 + 1.6 * sin(angle * 3.0 - uTime * 0.27 + uSeed * TAU));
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
    * smoothstep(0.15, 0.8, uEnergy); // no ember left on a dormant card
  fire = posterize(fire, 4.0, g);
  vec3 fireColor = mix(deepen(uTintA), uTintA, smoothstep(0.25, 0.6, fire));
  fireColor = mix(fireColor, mix(uTintA, vec3(1.0), 0.75), smoothstep(0.65, 1.0, fire));
  // a flame is opaque, it is its color that fades
  fire = smoothstep(0.0, 0.4, fire);

  vec4 frame = frameAt(g);

  // ---- outside of the card: what leaks out of it
  if (frame.a < 0.5) {
    vec2 d2 = abs(g - CENTER) - CARD * 0.5 + 3.0;
    float d = length(max(d2, 0.0)) - 3.0;
    float halo = exp(-max(d, 0.0) * 0.21) * (0.1 + 0.22 * max(uLight.z - 0.55, 0.0) + 0.5 * uHover + ring * 1.2);
    halo *= (0.55 + 0.45 * rays) * uEnergy;
    vec3 color = prism(angle / TAU + uTime * 0.05 + uSeed) * halo;
    float alpha = halo;
    float flame = fire * 0.92;
    color = color * (1.0 - flame) + fireColor * flame;
    alpha = alpha * (1.0 - flame) + flame;
    fragColor = vec4(color, alpha);
    return;
  }

  vec3 color = frame.rgb;
  float gold = goldAt(g);
  float banner = bannerAt(g) * (1.0 - step(0.2, gold));
  float shade = silhouette(g + normalize(uLight.xy + 1e-4) * (3.0 + 4.0 * uHover) + vec2(0.0, -2.0), 1.6);

  // ---- the banner: the argyle of the frame, cut in crystal over a deep nebula
  if (banner > 0.5) {
    // the lattice of the painted argyle: diamonds 16px wide, crossing at (24.5, 28.5)
    vec2 q = g - vec2(24.5, 28.5);
    vec2 lattice = vec2(q.x + q.y, q.x - q.y) / 16.0;
    vec2 cell = floor(lattice);
    vec2 local = fract(lattice) - 0.5;
    vec2 gem = hash2(cell + 3.0 + floor(uSeed * 50.0));

    // each diamond is a gem: a flat table in the middle, four bevels around it
    float table = step(max(abs(local.x), abs(local.y)), 0.25);
    vec2 side = abs(local.x) > abs(local.y) ? vec2(sign(local.x), 0.0) : vec2(0.0, sign(local.y));
    vec2 bevel = (side.x * vec2(1.0, 1.0) + side.y * vec2(1.0, -1.0)) * 0.7071 * (1.0 - table);
    vec3 n = normalize(vec3(bevel * 0.62 + (gem - 0.5) * 0.6, 1.0));

    // the tone of the painted diamond, seen through the gem
    float m = cell.x + cell.y + 1.0;
    float row = cell.x - cell.y;
    vec3 tone = vec3(0.180, 0.137, 0.251);
    if (mod(row, 2.0) < 0.5) {
      tone = mod((m - 1.0) * 0.5 + row * 0.5, 2.0) < 0.5
        ? vec3(0.247, 0.184, 0.333)
        : vec3(0.126, 0.086, 0.188);
    }
    float diffuse = dot(bevel, L.xy);
    color = mix(frame.rgb, tone * max(1.1 + 1.1 * diffuse, 0.7), uEnergy);

    // the nebula is refracted by each facet, so it breaks along their edges, and sits far behind them
    vec2 depth = g * 0.05 + n.xy * 0.85 + uLight.xy * (0.25 + 0.35 * uHover) + uSeed * 30.0;
    float cloud = nebula(depth);
    vec3 cloudColor = mix(deepen(uTintB), mix(deepen(uTintA), uTintA, 0.4), smoothstep(0.45, 0.85, cloud)) * 1.25;
    // dark behind the sprite, so it always stands out
    float vault = smoothstep(4.0, 44.0, length(toHeart * vec2(1.0, 0.85)));
    color *= mix(1.0, 0.62 + 0.38 * vault, uEnergy);
    color += cloudColor * posterize(smoothstep(0.42, 0.95, cloud), 8.0, g) * (0.3 + 0.3 * strength) * (0.35 + 0.65 * vault) * uEnergy;

    // rays, then the light caught by the facets
    color += mix(uTintA, vec3(1.0), 0.25) * posterize(rays * smoothstep(56.0, 12.0, reach), 6.0, g) * 0.2 * uEnergy;
    float catching = pow(max(dot(n, H), 0.0), 34.0);
    float flare = catching * catching * 0.35 + catching * (0.38 + 0.75 * strength);
    flare += (band * 0.9 + ring * 1.3) * (0.35 + 0.65 * gem.x);
    flare *= 0.5 + 0.5 * vault;
    // neighbouring gems never share the same color
    float hue = dot(n.xy, L.xy) * 0.8 + gem.y * 0.9 + (g.x + g.y) * 0.004 + uTime * 0.035;
    vec3 fireOfGem = holo(hue);
    // even away from the light, crystal is never colorless
    float ambient = (0.15 + 0.1 * diffuse + 0.1 * table) * (0.5 + 0.5 * vault) * (0.55 + 0.9 * gem.x);
    color += fireOfGem * ambient * uEnergy;
    color += fireOfGem * posterize(flare, 8.0, g) * uEnergy;
    // the facet facing the light flashes white for an instant
    color += vec3(1.0, 0.97, 1.0) * smoothstep(0.9, 1.0, catching * (0.8 + 0.3 * gem.x)) * 0.28 * strength;
    // ridges between gems
    float ridge = 1.0 - smoothstep(0.0, 0.07, min(0.5 - abs(local.x), 0.5 - abs(local.y)));
    color += fireOfGem * ridge * (0.1 + 0.3 * flare) * uEnergy;

    // the sprite floats above the crystal and casts its shadow on it
    color *= 1.0 - 0.6 * shade * uEnergy;
  } else if (gold < 0.2 && luma(frame.rgb) > 0.07) {
    // ---- around the banner: brushed metal, its streaks follow the light
    float streak = noise(vec2(g.x * 0.07 + g.y * 0.9, 3.0)) * 0.5 + 0.5;
    float brushed = pow(0.5 + 0.5 * cos((g.x - CENTER.x) * 0.07 - uLight.x * 2.6 + (g.y - CENTER.y) * 0.03), 5.0);
    color += prism(g.x * 0.011 + g.y * 0.02 - uLight.x * 0.35 + uTime * 0.03)
      * posterize(brushed * streak * (0.2 + 0.3 * strength) + (band + ring) * 0.35, 12.0, g) * 0.5 * uEnergy;
    color *= 1.0 - 0.45 * shade * uEnergy;
  }

  color = mix(color, fireColor, fire * (gold > 0.2 ? 0.3 : 0.75));

  // ---- the gold lines are molten, two sparks of light chase each other along them
  float turn = fract(atan((g.y - CENTER.y) * 1.2, g.x - CENTER.x) / TAU + 0.5);
  float behind = min(fract(uTime * 0.13 + uSeed - turn), fract(uTime * 0.13 + uSeed + 0.5 - turn));
  // a long tail behind, a short glow ahead
  float comet = max(exp(-behind * 17.0), exp(-(0.5 - behind) * 70.0)) * uEnergy;

  if (gold > 0.2) {
    float flow = noise(vec2(g.x * 0.06 + uTime * 0.25, g.y * 0.06 - uTime * 0.2));
    float wave = 0.5 + 0.5 * sin(g.x * 0.085 + g.y * 0.11 - uTime * 0.8 - uLight.x * 3.2 - uLight.y * 2.2 + flow * 4.0);
    float heat = gold * 0.36 + pow(wave, 3.0) * (0.3 + 0.35 * strength) + comet * 0.95 + band * 0.45 + ring * 0.8;
    heat = posterize(heat / 1.2, 9.0, g) * 1.2;
    vec3 metal = goldRamp(heat);
    metal = mix(metal, prism(turn * 2.0 + uTime * 0.1), smoothstep(0.45, 0.9, pow(wave, 3.0)) * 0.3 * strength);
    color = mix(frame.rgb, metal, uEnergy);
  } else {
    // the gold spills its light on the pixels around it
    float spill = 0.0;
    for (int y = -2; y <= 2; y++) {
      for (int x = -2; x <= 2; x++) {
        spill += goldAt(g + vec2(x, y)) / (1.5 + float(x * x + y * y));
      }
    }
    color += mix(vec3(1.0, 0.72, 0.3), prism(turn * 2.0 + uTime * 0.1), 0.35) * spill
      * (comet * 0.42 + (band + ring) * 0.16 + 0.025 * strength);
  }

  // ---- the card has a thickness: its edge catches the light too
  vec2 outward = normalize((g - CENTER) / CARD);
  vec2 border = min(g, CARD - g);
  float rim = min(border.x, border.y) < 1.0 || frameAt(g + sign(g - CENTER)).a < 0.5 ? 1.0 : 0.0;
  float facing = max(dot(outward, uLight.xy), 0.0);
  color += prism(turn + uTime * 0.06) * rim * (0.1 + facing * 0.85 * strength + ring + band * 0.5) * uEnergy;

  fragColor = vec4(color, 1.0);
}
`;

export const FRONT_SHADER = /* glsl */ `${COMMON}

uniform vec3 uStats; // whether there is a stat at the top right, the bottom left, the bottom right

vec4 texel(ivec2 t) {
  if (any(lessThan(t, ivec2(0))) || any(greaterThanEqual(t, textureSize(uSprite, 0)))) return vec4(0.0);
  return texelFetch(uSprite, t, 0);
}
float height(ivec2 t) {
  vec4 c = texel(t);
  return c.a * 0.35 + luma(c.rgb) * 1.1;
}

// additive light, clear of the stats so they can always be read
float clearOfStats(vec2 p) {
  float covered = max(
    uStats.x * step(62.0, p.x) * step(p.y, 23.0),
    max(uStats.y * step(p.x, 35.0) * step(57.0, p.y), uStats.z * step(62.0, p.x) * step(57.0, p.y))
  );
  return 1.0 - covered;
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
    color += sheen * spec * (0.12 + l * 0.75) * 0.55 * strength;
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

  float clear = clearOfStats(g) * uEnergy;

  // stars on the card
  float onCard = step(3.0, g.x) * step(g.x, 94.0) * step(3.0, g.y) * step(g.y, 78.0);
  // fewer of them on the sprite, which must stay readable
  float star = max(stars(g, 16.0, 0.55), stars(g + 8.0, 23.0, 0.4)) * onCard * clear * (s.a > 0.5 ? 0.35 : 1.0);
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
      8.0 + fract(rnd.x * 7.7 + k * 0.618) * 81.0 + sin(uTime * 1.3 + k * 2.0) * 4.0,
      76.0 - life * (84.0 + 18.0 * uHover)
    );
    vec2 d = abs(g - (floor(mote) + 0.5));
    float radius = rnd.y > 0.6 ? 1.1 : 0.5;
    float lit = step(d.x + d.y, radius) * mix(1.0, 0.45, step(0.5, d.x + d.y));
    lit *= smoothstep(0.0, 0.15, life) * smoothstep(1.0, 0.6, life) * clear * (0.5 + 0.5 * uHover);
    vec3 moteColor = mix(prism(k * 0.17 + life), vec3(1.0), 0.45);
    result.rgb = mix(result.rgb, moteColor, lit);
    result.a = mix(result.a, 1.0, lit);
  }

  fragColor = result;
}
`;
