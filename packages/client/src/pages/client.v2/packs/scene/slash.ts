import * as THREE from 'three';
import { gsap } from 'gsap';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const CUT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uDrawn;
  uniform float uWidth;
  varying vec2 vUv;
  void main() {
    // a blade of light: thin at both ends, drawn from one to the other
    float taper = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159);
    float width = max(uWidth * taper, 0.0001);
    float d = abs(vUv.y - 0.5) * 2.0 / width;
    float core = 1.0 - smoothstep(0.0, 0.35, d);
    float glow = pow(max(0.0, 1.0 - d), 2.0);
    float drawn = step(vUv.x, uDrawn);
    gl_FragColor = vec4(mix(uColor * 1.4, vec3(1.9), core), (core + glow * 0.5) * drawn);
  }
`;
const TRAIL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float edge = 1.0 - abs(vUv.y - 0.5) * 2.0;
    gl_FragColor = vec4(mix(uColor * 1.5, vec3(1.8), edge * edge), edge * vUv.x);
  }
`;
const TRAIL_POINTS = 26;
const TRAIL_LIFE = 0.22;

/** The blade: the trail behind the pointer, and the cut it leaves through the pack. */
export const createSlash = (scene: THREE.Scene) => {
  const material = (fragmentShader: string) =>
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('white') },
        uDrawn: { value: 0 },
        uWidth: { value: 1 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

  const cut = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 0.32),
    material(CUT_FRAGMENT)
  );
  cut.visible = false;
  cut.renderOrder = 20;
  scene.add(cut);
  const { uDrawn, uWidth, uColor } = cut.material.uniforms;

  const positions = new Float32Array(TRAIL_POINTS * 2 * 3);
  const uvs = new Float32Array(TRAIL_POINTS * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i < TRAIL_POINTS - 1; i++) {
    const at = i * 2;
    indices.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
  }
  const trailGeometry = new THREE.BufferGeometry();
  trailGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(positions, 3)
  );
  trailGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  trailGeometry.setIndex(indices);
  const trail = new THREE.Mesh(trailGeometry, material(TRAIL_FRAGMENT));
  trail.frustumCulled = false;
  trail.renderOrder = 19;
  scene.add(trail);
  let points: { at: THREE.Vector3; age: number }[] = [];

  return {
    /** cuts across the screen, through a point */
    play(
      center: THREE.Vector3,
      direction: THREE.Vector3,
      color: THREE.ColorRepresentation
    ) {
      gsap.killTweensOf([uDrawn, uWidth]);
      uColor.value.set(color);
      cut.position.copy(center);
      cut.position.z += 0.5;
      cut.rotation.z = Math.atan2(direction.y, direction.x);
      cut.visible = true;
      uWidth.value = 1;
      gsap.fromTo(
        uDrawn,
        { value: 0.2 },
        { value: 1, duration: 0.09, ease: 'power2.out' }
      );
      gsap.to(uWidth, {
        value: 0,
        duration: 0.5,
        delay: 0.14,
        ease: 'power3.in',
        onComplete: () => {
          cut.visible = false;
        }
      });
    },
    trailTo(point: THREE.Vector3, color: THREE.ColorRepresentation) {
      trail.material.uniforms.uColor.value.set(color);
      points.push({ at: point.clone(), age: 0 });
      if (points.length > TRAIL_POINTS) points.shift();
    },
    update(delta: number) {
      points.forEach(point => {
        point.age += delta;
      });
      points = points.filter(({ age }) => age < TRAIL_LIFE);
      trail.visible = points.length > 2;
      if (!trail.visible) return;
      for (let i = 0; i < TRAIL_POINTS; i++) {
        // the points left over all sit at the tip
        const index = Math.min(i, points.length - 1);
        const { at, age } = points[index];
        const before = points[Math.max(0, index - 1)].at;
        const after = points[Math.min(points.length - 1, index + 1)].at;
        const dx = after.x - before.x;
        const dy = after.y - before.y;
        const length = Math.hypot(dx, dy) || 1;
        const progress = index / (points.length - 1);
        const width = 0.17 * Math.sin(progress ** 0.6 * Math.PI * 0.92);
        const nx = (-dy / length) * width;
        const ny = (dx / length) * width;
        positions.set(
          [at.x + nx, at.y + ny, at.z, at.x - nx, at.y - ny, at.z],
          i * 6
        );
        const strength = progress * (1 - age / TRAIL_LIFE);
        uvs.set([strength, 0, strength, 1], i * 4);
      }
      trailGeometry.attributes.position.needsUpdate = true;
      trailGeometry.attributes.uv.needsUpdate = true;
    },
    dispose() {
      gsap.killTweensOf([uDrawn, uWidth]);
      cut.geometry.dispose();
      cut.material.dispose();
      trailGeometry.dispose();
      trail.material.dispose();
    }
  };
};
