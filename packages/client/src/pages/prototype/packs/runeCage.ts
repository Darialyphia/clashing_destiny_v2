import * as THREE from 'three';
import { gsap } from 'gsap';
import { createRuneRingTexture } from '@/card/components/packV2/scene/textures';

const RINGS = [
  { radius: 1.5, tilt: [0.5, 0, 0], spin: [0, 0.9, 0.5] },
  { radius: 1.95, tilt: [0, 0.7, 0.4], spin: [0.7, 0.35, -0.6] },
  { radius: 2.45, tilt: [0.9, 0.3, 0], spin: [-0.45, 0.6, 0.35] }
];

/** The circles of runes that lock around the pack, one for each strike it takes. */
export const createRuneCage = (scene: THREE.Scene) => {
  const texture = createRuneRingTexture();
  const group = new THREE.Group();
  scene.add(group);

  const makeCircle = (geometry: THREE.BufferGeometry) => {
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    group.add(mesh);
    return { mesh, material };
  };

  // a full circle behind the pack, then rings turning around it
  const seal = makeCircle(new THREE.PlaneGeometry(4.6, 4.6));
  seal.mesh.position.z = -0.9;
  const rings = RINGS.map(({ radius, tilt }) => {
    // only the band of runes at the edge of the circle
    const ring = makeCircle(new THREE.RingGeometry(radius * 0.7, radius, 72));
    ring.mesh.rotation.set(tilt[0], tilt[1], tilt[2]);
    return ring;
  });
  const circles = [seal, ...rings];
  let speed = 1;

  const show = ({ mesh, material }: (typeof circles)[number], from: number) => {
    gsap.killTweensOf([mesh.scale, material]);
    mesh.visible = true;
    gsap.fromTo(
      mesh.scale,
      { x: from, y: from, z: from },
      { x: 1, y: 1, z: 1, duration: 0.55, ease: 'expo.out' }
    );
    gsap.fromTo(
      material,
      { opacity: 0 },
      { opacity: 0.8, duration: 0.25, ease: 'power2.out' }
    );
  };

  return {
    group,
    /** the circle of a stage closes on the pack */
    lock(stage: number) {
      const circle = circles[stage];
      if (circle && !circle.mesh.visible) show(circle, stage ? 3.2 : 0.2);
    },
    /** they burst outwards, or fade when nothing opened */
    release(isBurst: boolean) {
      circles.forEach(({ mesh, material }, i) => {
        if (!mesh.visible) return;
        gsap.killTweensOf([mesh.scale, material]);
        const size = isBurst ? 4 + i : 0.4;
        gsap.to(mesh.scale, {
          x: size,
          y: size,
          z: size,
          duration: 0.7,
          ease: 'expo.out'
        });
        gsap.to(material, {
          opacity: 0,
          duration: 0.55,
          onComplete: () => {
            mesh.visible = false;
          }
        });
      });
    },
    setSpeed(next: number) {
      speed = next;
    },
    update(delta: number, center: THREE.Vector3, color: THREE.Color) {
      group.position.copy(center);
      seal.mesh.rotation.z += delta * 0.35 * speed;
      rings.forEach(({ mesh }, i) => {
        const [x, y, z] = RINGS[i].spin;
        mesh.rotation.x += delta * x * speed;
        mesh.rotation.y += delta * y * speed;
        mesh.rotation.z += delta * z * speed;
      });
      circles.forEach(({ material }, i) => {
        material.color.copy(color).multiplyScalar(i ? 1.7 : 0.9);
      });
    },
    dispose() {
      circles.forEach(({ mesh, material }) => {
        gsap.killTweensOf([mesh.scale, material]);
        mesh.geometry.dispose();
        material.dispose();
      });
      texture.dispose();
    }
  };
};
