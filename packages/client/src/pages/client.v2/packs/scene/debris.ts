import * as THREE from 'three';

const COUNT = 80;
const GRAVITY = 9;

/** a stone: a ball with its corners knocked about */
const createStone = () => {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const position = geometry.attributes.position;
  const at = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i);
    // the faces share their corners: the same corner always moves the same way
    const bump = Math.sin(at.x * 12.9 + at.y * 78.2 + at.z * 37.7) * 0.32;
    at.multiplyScalar(0.82 + bump);
    position.setXYZ(i, at.x, at.y, at.z);
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** Rubble around the altar: it breaks out of the floor as the pack charges, and the blast scatters it. */
export const createDebris = (scene: THREE.Scene) => {
  const material = new THREE.MeshStandardMaterial({
    color: '#453d5c',
    roughness: 0.95,
    flatShading: true,
    emissive: new THREE.Color('black')
  });
  const mesh = new THREE.InstancedMesh(createStone(), material, COUNT);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const stones = Array.from({ length: COUNT }, (_, i) => {
    // none in front of the altar, where they would hide it
    const angle = Math.PI * (0.92 + Math.random() * 1.16);
    const radius = 2.9 + Math.random() * 4.2;
    const home = new THREE.Vector3(
      Math.cos(angle) * radius * 1.15,
      0.02,
      Math.sin(angle) * radius * 0.75
    );
    return {
      home,
      position: home.clone(),
      velocity: new THREE.Vector3(),
      rotation: new THREE.Euler(
        Math.random() * 6,
        Math.random() * 6,
        Math.random() * 6
      ),
      spin: new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).multiplyScalar(2),
      size: 0.035 + Math.random() ** 3 * 0.24,
      shape: new THREE.Vector3(
        0.7 + Math.random() * 0.7,
        0.55 + Math.random() * 0.8,
        0.6 + Math.random() * 0.6
      ),
      /** 0 inside the floor, 1 out of it */
      presence: 0,
      height: 0.6 + Math.random() * 4.4,
      phase: i
    };
  });
  const dummy = new THREE.Object3D();
  let time = 0;
  /** how long the stones are still thrown by the blast */
  let thrown = 0;

  return {
    /** everything jumps, e.g. when lightning strikes */
    jolt(power: number) {
      stones.forEach(stone => {
        stone.velocity.y += power * (0.6 + Math.random());
      });
    },
    blast(center: THREE.Vector3, power: number) {
      thrown = 1.9;
      stones.forEach(stone => {
        const away = stone.position.clone().sub(center);
        const distance = Math.max(away.length(), 1);
        stone.velocity
          .copy(away.normalize())
          .multiplyScalar(
            (power * (0.6 + Math.random() * 0.8)) / distance ** 0.4
          );
        stone.velocity.y += power * 0.35 * Math.random();
        stone.spin.multiplyScalar(3);
      });
    },
    update(delta: number, energy: number, color: THREE.Color) {
      time += delta;
      thrown = Math.max(0, thrown - delta);
      material.emissive.copy(color).multiplyScalar(energy * 0.12);
      stones.forEach((stone, i) => {
        const { position, velocity, home } = stone;
        if (thrown > 0) {
          velocity.y -= GRAVITY * delta;
        } else {
          // a spring holds each stone at its height
          const bob = Math.sin(time * 1.3 + stone.phase) * 0.12 * energy;
          const y = home.y + energy * stone.height + bob;
          velocity.x += (home.x - position.x) * 5 * delta;
          velocity.y += (y - position.y) * 7 * delta;
          velocity.z += (home.z - position.z) * 5 * delta;
          velocity.multiplyScalar(Math.exp(-delta * 3));
          stone.spin.multiplyScalar(Math.exp(-delta * 0.4));
        }
        position.addScaledVector(velocity, delta);
        if (position.y < home.y) {
          position.y = home.y;
          velocity.y *= -0.3;
          velocity.x *= 0.7;
          velocity.z *= 0.7;
        }
        const turning = position.y > home.y + 0.03 ? 1 : 0;
        stone.rotation.x += stone.spin.x * delta * turning;
        stone.rotation.y += stone.spin.y * delta * turning;
        stone.rotation.z += stone.spin.z * delta * turning;
        dummy.position.copy(position);
        dummy.rotation.copy(stone.rotation);
        const isOut = thrown > 0 || energy > 0.12;
        stone.presence +=
          ((isOut ? 1 : 0) - stone.presence) * (1 - Math.exp(-delta * 4));
        dummy.scale
          .copy(stone.shape)
          .multiplyScalar(stone.size * stone.presence);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      mesh.dispose();
    }
  };
};
