import * as THREE from 'three';

const VERTEX = /* glsl */ `
  attribute float side;
  varying float vSide;
  void main() {
    vSide = side;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vSide;
  void main() {
    float edge = 1.0 - abs(vSide);
    float core = smoothstep(0.55, 0.9, edge);
    gl_FragColor = vec4(mix(uColor * 2.2, vec3(4.0), core), pow(edge, 2.4) * uOpacity);
  }
`;

const BOLTS = 18;
const POINTS = 20;
const BRANCHES = 3;
const BRANCH_POINTS = 8;
const QUADS = POINTS - 1 + BRANCHES * (BRANCH_POINTS - 1);
/** how long a bolt keeps its shape before it jumps to another one */
const JUMP_MS = 0.05;

const random = (spread: number) => (Math.random() - 0.5) * 2 * spread;

type StrikeOptions = {
  width?: number;
  life?: number;
  /** how far it strays from the straight line */
  jag?: number;
  branches?: number;
};

/** Bolts of lightning: jagged ribbons that jump to a new shape while they last. */
export const createLightning = (scene: THREE.Scene) => {
  const group = new THREE.Group();
  scene.add(group);

  const bolts = Array.from({ length: BOLTS }, () => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(QUADS * 6 * 3);
    const sides = new Float32Array(QUADS * 6);
    for (let i = 0; i < QUADS; i++) sides.set([-1, 1, -1, -1, 1, 1], i * 6);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('side', new THREE.BufferAttribute(sides, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color() },
        uOpacity: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return {
      mesh,
      geometry,
      material,
      positions,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      jump: 0,
      width: 0.1,
      jag: 0.3,
      branches: 0
    };
  });
  type Bolt = (typeof bolts)[number];
  let next = 0;

  const jaggedPath = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    count: number,
    jag: number
  ) => {
    let drift = 0;
    const along = to.clone().sub(from);
    const across = new THREE.Vector3(-along.y, along.x, 0).normalize();
    return Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      drift = drift * 0.72 + random(jag);
      // it starts and lands where it was told to
      const freedom = Math.sin(t * Math.PI) ** 0.5;
      return from
        .clone()
        .addScaledVector(along, t)
        .addScaledVector(across, drift * freedom);
    });
  };

  const writeRibbon = (
    bolt: Bolt,
    path: THREE.Vector3[],
    offset: number,
    width: number
  ) => {
    const { positions } = bolt;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / length;
      const ny = (b.x - a.x) / length;
      const wa = width * (1 - (i / path.length) * 0.6);
      const wb = width * (1 - ((i + 1) / path.length) * 0.6);
      const corners = [
        [a, -wa],
        [a, wa],
        [b, -wb],
        [b, -wb],
        [a, wa],
        [b, wb]
      ] as const;
      corners.forEach(([point, w], corner) => {
        const at = (offset + i) * 18 + corner * 3;
        positions[at] = point.x + nx * w;
        positions[at + 1] = point.y + ny * w;
        positions[at + 2] = point.z;
      });
    }
  };

  const reshape = (bolt: Bolt) => {
    const path = jaggedPath(bolt.from, bolt.to, POINTS, bolt.jag);
    bolt.positions.fill(0);
    writeRibbon(bolt, path, 0, bolt.width);
    const reach = bolt.from.distanceTo(bolt.to);
    for (let i = 0; i < bolt.branches; i++) {
      const start = path[3 + Math.floor(Math.random() * (POINTS - 8))];
      const end = start
        .clone()
        .lerp(bolt.to, 0.3 + Math.random() * 0.3)
        .add(new THREE.Vector3(random(reach * 0.3), random(reach * 0.12), 0));
      writeRibbon(
        bolt,
        jaggedPath(start, end, BRANCH_POINTS, bolt.jag * 0.6),
        POINTS - 1 + i * (BRANCH_POINTS - 1),
        bolt.width * 0.45
      );
    }
    bolt.geometry.attributes.position.needsUpdate = true;
    bolt.jump = JUMP_MS;
  };

  return {
    strike(
      from: THREE.Vector3,
      to: THREE.Vector3,
      color: THREE.ColorRepresentation,
      {
        width = 0.12,
        life = 0.4,
        jag = 0.34,
        branches = BRANCHES
      }: StrikeOptions = {}
    ) {
      const bolt = bolts[next];
      next = (next + 1) % BOLTS;
      bolt.from.copy(from);
      bolt.to.copy(to);
      bolt.life = bolt.maxLife = life;
      Object.assign(bolt, { width, jag, branches });
      bolt.material.uniforms.uColor.value.set(color);
      bolt.mesh.visible = true;
      reshape(bolt);
    },
    update(delta: number) {
      for (const bolt of bolts) {
        if (!bolt.mesh.visible) continue;
        bolt.life -= delta;
        if (bolt.life <= 0) {
          bolt.mesh.visible = false;
          continue;
        }
        bolt.jump -= delta;
        if (bolt.jump <= 0) reshape(bolt);
        const left = bolt.life / bolt.maxLife;
        bolt.material.uniforms.uOpacity.value =
          left ** 0.6 * (0.55 + Math.random() * 0.45);
      }
    },
    dispose() {
      bolts.forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
      scene.remove(group);
    }
  };
};
