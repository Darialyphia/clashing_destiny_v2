import * as THREE from 'three';
import { gsap } from 'gsap';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { NOISE } from './glsl';

const WAVES = 5;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  #define WAVES ${WAVES}
  #define TAPS 9
  uniform sampler2D tDiffuse;
  uniform float uAspect;
  uniform float uTime;
  uniform vec2 uFocus;
  uniform float uBlur;
  uniform float uSplit;
  uniform float uVignette;
  uniform float uBlack;
  uniform float uNegative;
  uniform float uLines;
  uniform float uPrism;
  uniform vec3 uTint;
  // the center on screen, then the radius
  uniform vec3 uWaves[WAVES];
  uniform float uPowers[WAVES];
  varying vec2 vUv;
  ${NOISE}

  vec3 rainbow(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    // shockwaves bend the picture as they pass
    vec2 uv = vUv;
    for (int i = 0; i < WAVES; i++) {
      vec2 delta = vUv - uWaves[i].xy;
      delta.x *= uAspect;
      float dist = max(length(delta), 0.0001);
      float band = 1.0 - smoothstep(0.0, 0.11, abs(dist - uWaves[i].z));
      vec2 direction = delta / dist;
      direction.x /= uAspect;
      uv -= direction * band * uPowers[i];
    }

    // a blow pulls the picture towards the focus, and its colours apart
    vec2 away = uv - uFocus;
    vec3 color = vec3(0.0);
    if (uBlur > 0.002) {
      float grain = hash(vUv * 913.0);
      for (int i = 0; i < TAPS; i++) {
        float t = (float(i) + grain) / float(TAPS);
        vec2 at = uFocus + away * (1.0 - uBlur * t);
        color.r += texture2D(tDiffuse, at + away * uSplit).r;
        color.g += texture2D(tDiffuse, at).g;
        color.b += texture2D(tDiffuse, at - away * uSplit).b;
      }
      color /= float(TAPS);
    } else {
      color.r = texture2D(tDiffuse, uv + away * uSplit).r;
      color.g = texture2D(tDiffuse, uv).g;
      color.b = texture2D(tDiffuse, uv - away * uSplit).b;
    }

    vec2 fromCenter = (vUv - 0.5) * vec2(uAspect, 1.0);
    float radius = length(fromCenter);
    float light = dot(color, vec3(0.3, 0.6, 0.1));

    // the light of a foil runs through the picture
    if (uPrism > 0.001) {
      vec3 hues = rainbow(radius * 0.9 + fromCenter.x * 0.35 - uTime * 0.35);
      color = mix(color, color * (0.55 + hues) + hues * light * 0.35, uPrism);
    }

    // the frame of a manga where the blow lands: light turns to ink
    if (uNegative > 0.001) {
      float ink = smoothstep(0.52, 0.62, light);
      color = mix(color, mix(uTint, vec3(0.015, 0.01, 0.02), ink), uNegative);
    }
    if (uLines > 0.001) {
      vec2 toFocus = (vUv - uFocus) * vec2(uAspect, 1.0);
      float angle = atan(toFocus.y, toFocus.x);
      float jitter = floor(uTime * 20.0) * 13.0;
      float line = smoothstep(0.62, 0.8, noise(vec2(angle * 26.0, jitter)));
      float reach = smoothstep(0.34, 0.95, length(toFocus) + 0.12 * noise(vec2(angle * 9.0, jitter + 3.0)));
      vec3 lineColor = mix(vec3(1.0), vec3(0.015, 0.01, 0.02), uNegative);
      color = mix(color, lineColor, line * reach * uLines);
    }

    color *= 1.0 - uVignette * smoothstep(0.32, 1.0, radius);
    color *= 1.0 - uBlack;
    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * What a blow does to the whole picture: shockwaves, a zoom blur, colours pulled apart,
 * a negative frame, speed lines, a blackout. It comes last, over the finished picture.
 */
export const createImpactPass = () => {
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uFocus: { value: new THREE.Vector2(0.5, 0.5) },
      uBlur: { value: 0 },
      uSplit: { value: 0 },
      uVignette: { value: 0.35 },
      uBlack: { value: 0 },
      uNegative: { value: 0 },
      uLines: { value: 0 },
      uPrism: { value: 0 },
      uTint: { value: new THREE.Color('white') },
      uWaves: {
        value: Array.from({ length: WAVES }, () => new THREE.Vector3(0, 0, -1))
      },
      uPowers: { value: new Array(WAVES).fill(0) }
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT
  });
  const { uniforms } = pass;
  type Amount =
    | 'uBlur'
    | 'uSplit'
    | 'uVignette'
    | 'uBlack'
    | 'uNegative'
    | 'uLines'
    | 'uPrism';
  const waves = Array.from({ length: WAVES }, () => ({ power: 0 }));
  let nextWave = 0;

  return {
    pass,
    uniforms,
    /** eases an amount to a value, after an optional jump to another one */
    to(
      name: Amount,
      value: number,
      duration: number,
      { from, ease = 'power2.out' }: { from?: number; ease?: string } = {}
    ) {
      gsap.killTweensOf(uniforms[name]);
      if (from !== undefined) uniforms[name].value = from;
      if (!duration) uniforms[name].value = value;
      else gsap.to(uniforms[name], { value, duration, ease });
    },
    /** a shockwave leaves from a point of the screen, given from 0 to 1 from the bottom left */
    wave({ x, y }: { x: number; y: number }, power: number, duration = 0.9) {
      const index = nextWave;
      nextWave = (nextWave + 1) % WAVES;
      const center = uniforms.uWaves.value[index] as THREE.Vector3;
      const state = waves[index];
      gsap.killTweensOf([center, state]);
      center.set(x, y, 0);
      gsap.to(center, { z: 1.5, duration, ease: 'power2.out' });
      gsap.fromTo(
        state,
        { power },
        {
          power: 0,
          duration,
          ease: 'power1.in',
          onUpdate: () => {
            uniforms.uPowers.value[index] = state.power;
          }
        }
      );
    },
    dispose() {
      gsap.killTweensOf([
        ...Object.values(uniforms),
        ...uniforms.uWaves.value,
        ...waves
      ]);
      pass.dispose();
    }
  };
};
