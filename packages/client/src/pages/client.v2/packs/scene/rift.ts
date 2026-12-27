import * as THREE from 'three';
import { gsap } from 'gsap';
import { NOISE } from './glsl';

const VERTEX = /* glsl */ `
  varying vec2 vPlane;
  void main() {
    vPlane = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpen;
  uniform float uHeat;
  uniform float uTime;
  varying vec2 vPlane;
  ${NOISE}
  void main() {
    vec2 p = vPlane / 8.5;
    float r = length(p * vec2(0.8, 1.1));
    // everything turns, faster near the middle
    float spin = atan(p.y, p.x) + 1.5 / (r + 0.32) - uTime * 0.4;
    vec2 q = vec2(cos(spin), sin(spin)) * r;
    float smoke = fbm(q * 3.0 + vec2(uTime * 0.07, -uTime * 0.05));
    float arms = pow(0.5 + 0.5 * sin(spin * 2.0 + smoke * 9.0), 2.0);
    // threads of light, where the noise folds
    float fold = 1.0 - abs(fbm(q * 6.0 - uTime * 0.09) * 2.1 - 1.0);
    float threads = pow(clamp(fold, 0.0, 1.0), 14.0);

    // it is wide from the start, and barely there
    float power = min(1.0, uOpen * 1.5);
    float edge = (0.62 + uOpen * 0.4) * (0.55 + smoke * 0.95);
    float inside = 1.0 - smoothstep(edge * 0.2, edge, r);
    float eye = exp(-r * r * 60.0) * uOpen;

    float body = smoke * smoke * (0.25 + arms * 1.1);
    vec3 color = uColor * body * (0.7 + uHeat * 0.6);
    color += mix(uColor, vec3(1.0), 0.25) * threads * (0.5 + uHeat);
    color += mix(uColor, vec3(1.0), 0.6) * eye * (0.7 + uHeat * 1.6);

    // it stands behind the hall: it doesn't reach over the floor
    float ground = smoothstep(-6.6, -4.0, vPlane.y);
    float alpha = clamp(0.35 + body * 1.2 + threads + eye, 0.0, 1.0);
    gl_FragColor = vec4(color, alpha * inside * ground * power);
  }
`;

/** The storm that opens in the sky behind the altar: the rarer the pack, the wider. */
export const createRift = (scene: THREE.Scene) => {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color('#5a72ff') },
      uOpen: { value: 0 },
      uHeat: { value: 0 },
      uTime: { value: 0 }
    },
    transparent: true,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), material);
  mesh.position.set(0, 4.2, -9.5);
  mesh.renderOrder = -10;
  scene.add(mesh);
  const { uColor, uOpen, uHeat, uTime } = material.uniforms;

  return {
    /** opens to a width, from 0 to 1 */
    open(amount: number, duration = 0.9, ease = 'back.out(1.6)') {
      gsap.killTweensOf(uOpen);
      gsap.to(uOpen, { value: amount, duration, ease });
    },
    /** burns bright, then cools down */
    flare(amount: number, duration = 1.2) {
      gsap.killTweensOf(uHeat);
      gsap.fromTo(
        uHeat,
        { value: Math.max(amount, uHeat.value) },
        { value: 0, duration, ease: 'power2.out' }
      );
    },
    update(delta: number, color: THREE.Color) {
      uTime.value += delta * (1 + uHeat.value * 1.5);
      uColor.value.lerp(color, 1 - Math.exp(-delta * 5));
      mesh.visible = uOpen.value > 0.005;
    },
    dispose() {
      gsap.killTweensOf([uOpen, uHeat]);
      mesh.geometry.dispose();
      material.dispose();
    }
  };
};
