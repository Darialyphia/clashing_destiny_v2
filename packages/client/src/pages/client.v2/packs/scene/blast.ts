import * as THREE from 'three';
import { gsap } from 'gsap';
import { NOISE } from './glsl';

const BEAM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vFacing;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vFacing = abs(normalize(normalMatrix * normal).z);
    gl_Position = projectionMatrix * view;
  }
`;
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uPower;
  uniform float uTime;
  varying vec2 vUv;
  varying float vFacing;
  ${NOISE}
  void main() {
    float stream = fbm(vec2(vUv.x * 22.0, vUv.y * 5.0 - uTime * 3.2));
    float threads = smoothstep(0.42, 0.75, stream);
    float body = pow(vFacing, 1.6);
    float height = smoothstep(0.0, 0.03, vUv.y) * (1.0 - vUv.y * 0.45);
    vec3 color = mix(uColor * 1.5, vec3(1.7), body * body * 0.4);
    gl_FragColor = vec4(color, (body * 0.4 + threads * 0.8 * vFacing) * height * uPower);
  }
`;

const RING_VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vAt = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const RING_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vAt;
  void main() {
    // a sharp front, and what it drags behind
    float r = length(vAt);
    float front = smoothstep(0.93, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
    float wake = pow(smoothstep(0.35, 0.96, r), 3.0) * (1.0 - smoothstep(0.95, 1.0, r));
    gl_FragColor = vec4(uColor * (1.0 + front), (front + wake * 0.35) * uOpacity);
  }
`;

const STREAK_VERTEX = /* glsl */ `
  uniform float uProgress;
  uniform float uSpread;
  attribute vec3 aDirection;
  attribute float aSeed;
  attribute vec2 aCorner;
  varying float vAlong;
  varying float vSide;
  void main() {
    vAlong = aCorner.x;
    vSide = aCorner.y;
    float head = 0.4 + uProgress * uSpread * (0.35 + aSeed);
    float tail = max(0.3, head - (1.0 + aSeed * 3.0) * (1.0 - uProgress));
    vec4 a = modelViewMatrix * vec4(aDirection * tail, 1.0);
    vec4 b = modelViewMatrix * vec4(aDirection * head, 1.0);
    vec2 along = normalize(b.xy / max(-b.z, 0.1) - a.xy / max(-a.z, 0.1) + 0.00001);
    vec4 at = mix(a, b, aCorner.x);
    at.xy += vec2(-along.y, along.x) * aCorner.y * (0.012 + 0.03 * aSeed);
    gl_Position = projectionMatrix * at;
  }
`;
const STREAK_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uProgress;
  varying float vAlong;
  varying float vSide;
  void main() {
    float fade = vAlong * (1.0 - abs(vSide)) * (1.0 - uProgress);
    gl_FragColor = vec4(mix(uColor * 2.5, vec3(3.0), vAlong * 0.6), fade);
  }
`;

const STREAKS = 150;
const BEAM_HEIGHT = 20;

/** What comes out of a pack that bursts: a pillar of light, a ring on the floor, streaks in the air. */
export const createBlast = (scene: THREE.Scene, floorY: number) => {
  const additive = {
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  } as const;

  const beamMaterial = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color() },
      uPower: { value: 0 },
      uTime: { value: 0 }
    },
    ...additive
  });
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 1, BEAM_HEIGHT, 48, 1, true),
    beamMaterial
  );
  beam.position.y = floorY + BEAM_HEIGHT / 2;
  beam.visible = false;
  scene.add(beam);

  const rings = Array.from({ length: 2 }, () => {
    const material = new THREE.ShaderMaterial({
      vertexShader: RING_VERTEX,
      fragmentShader: RING_FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color() },
        uOpacity: { value: 0 }
      },
      ...additive
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.12;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, material };
  });

  const directions = new Float32Array(STREAKS * 6 * 3);
  const seeds = new Float32Array(STREAKS * 6);
  const corners = new Float32Array(STREAKS * 6 * 2);
  const direction = new THREE.Vector3();
  for (let i = 0; i < STREAKS; i++) {
    direction
      .set(
        Math.random() - 0.5,
        Math.random() * 0.9 - 0.25,
        (Math.random() - 0.4) * 0.9
      )
      .normalize();
    const seed = Math.random();
    for (let corner = 0; corner < 6; corner++) {
      direction.toArray(directions, (i * 6 + corner) * 3);
      seeds[i * 6 + corner] = seed;
    }
    corners.set([0, -1, 0, 1, 1, -1, 1, -1, 0, 1, 1, 1], i * 12);
  }
  const streakGeometry = new THREE.BufferGeometry();
  // three needs positions to know how much to draw
  streakGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(directions, 3)
  );
  streakGeometry.setAttribute(
    'aDirection',
    new THREE.BufferAttribute(directions, 3)
  );
  streakGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  streakGeometry.setAttribute('aCorner', new THREE.BufferAttribute(corners, 2));
  const streakMaterial = new THREE.ShaderMaterial({
    vertexShader: STREAK_VERTEX,
    fragmentShader: STREAK_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color() },
      uProgress: { value: 0 },
      uSpread: { value: 12 }
    },
    ...additive
  });
  const streaks = new THREE.Mesh(streakGeometry, streakMaterial);
  streaks.frustumCulled = false;
  streaks.visible = false;
  scene.add(streaks);

  const beamUniforms = beamMaterial.uniforms;
  const streakUniforms = streakMaterial.uniforms;

  return {
    /** light pours up from the altar for `hold` seconds */
    beam(color: THREE.ColorRepresentation, width: number, hold: number) {
      gsap.killTweensOf([beam.scale, beamUniforms.uPower]);
      beamUniforms.uColor.value.set(color);
      beam.visible = true;
      gsap.fromTo(
        beam.scale,
        { x: 0.05, z: 0.05 },
        { x: width, z: width, duration: 0.35, ease: 'expo.out' }
      );
      gsap
        .timeline({
          onComplete: () => {
            beam.visible = false;
          }
        })
        .fromTo(beamUniforms.uPower, { value: 0 }, { value: 1, duration: 0.06 })
        .to(beamUniforms.uPower, { value: 0.55, duration: hold })
        .to(beamUniforms.uPower, { value: 0, duration: 0.7, ease: 'power2.in' })
        .to(
          beam.scale,
          { x: 0.05, z: 0.05, duration: 0.7, ease: 'power2.in' },
          '<'
        );
    },
    ring(color: THREE.ColorRepresentation, size: number, duration = 0.9) {
      const ring = rings.find(({ mesh }) => !mesh.visible) ?? rings[0];
      const { uColor, uOpacity } = ring.material.uniforms;
      gsap.killTweensOf([ring.mesh.scale, uOpacity]);
      uColor.value.set(color);
      ring.mesh.visible = true;
      gsap.fromTo(
        ring.mesh.scale,
        { x: 1.5, y: 1.5 },
        { x: size, y: size, duration, ease: 'power3.out' }
      );
      gsap.fromTo(
        uOpacity,
        { value: 1 },
        {
          value: 0,
          duration,
          ease: 'power1.in',
          onComplete: () => {
            ring.mesh.visible = false;
          }
        }
      );
    },
    streaks(
      center: THREE.Vector3,
      color: THREE.ColorRepresentation,
      spread = 12,
      duration = 0.8
    ) {
      gsap.killTweensOf(streakUniforms.uProgress);
      streaks.position.copy(center);
      streaks.rotation.z = Math.random() * 6;
      streakUniforms.uColor.value.set(color);
      streakUniforms.uSpread.value = spread;
      streaks.visible = true;
      gsap.fromTo(
        streakUniforms.uProgress,
        { value: 0 },
        {
          value: 1,
          duration,
          ease: 'expo.out',
          onComplete: () => {
            streaks.visible = false;
          }
        }
      );
    },
    update(delta: number) {
      beamUniforms.uTime.value += delta;
    },
    dispose() {
      gsap.killTweensOf([
        beam.scale,
        beamUniforms.uPower,
        streakUniforms.uProgress,
        ...rings.flatMap(({ mesh, material }) => [
          mesh.scale,
          material.uniforms.uOpacity
        ])
      ]);
      beam.geometry.dispose();
      beamMaterial.dispose();
      streakGeometry.dispose();
      streakMaterial.dispose();
      rings.forEach(({ mesh, material }) => {
        mesh.geometry.dispose();
        material.dispose();
      });
    }
  };
};
