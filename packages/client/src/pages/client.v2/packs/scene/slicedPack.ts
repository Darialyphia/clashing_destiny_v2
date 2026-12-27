import * as THREE from 'three';
import { gsap } from 'gsap';
import type { PackMesh } from '@/card/components/packV2/scene/packMesh';
import { cloneWrapper } from './packHalo';

const WHITE = new THREE.Color('white');

/**
 * The two halves of a pack that was cut: copies of the whole pack, each hidden on one side of
 * the cut, so that it can go through the pack at any angle.
 */
export const createSlicedPack = (scene: THREE.Scene, pack: PackMesh) => {
  const halves = [1, -1].map(side => {
    const group = cloneWrapper(pack.group);
    const plane = new THREE.Plane();
    const materials = [pack.frontMaterial, pack.backMaterial].map(source => {
      const material = source.clone();
      material.clippingPlanes = [plane];
      return { source, material };
    });
    group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.material = materials.find(
        ({ source }) => source === object.material
      )!.material;
    });
    group.visible = false;
    scene.add(group);
    return { side, group, plane, materials, cut: new THREE.Plane() };
  });
  const normal = new THREE.Vector3();
  const copyLook = () => {
    for (const { materials } of halves) {
      materials.forEach(({ source, material }) => {
        material.map = source.map;
        material.emissiveMap = source.emissiveMap;
        // the light of the pack is not copied: they shine by themselves
        material.emissive.copy(source.emissive).lerp(WHITE, 0.4);
        material.emissiveIntensity = source.emissiveIntensity + 0.45;
        material.needsUpdate = true;
      });
    }
  };
  const tweened = () =>
    halves.flatMap(({ group }) => [group.position, group.rotation]);

  return {
    /** compiles what they need before the first cut */
    async prepare(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
      copyLook();
      const { clippingPlanes } = renderer;
      renderer.clippingPlanes = [halves[0].plane];
      const compiled = halves.map(({ group }) =>
        renderer.compileAsync(group, camera, scene)
      );
      renderer.clippingPlanes = clippingPlanes;
      await Promise.all(compiled);
    },
    /** takes the place of the pack, cut along a direction. `offset` is how far from its middle */
    cut(direction: THREE.Vector3, offset: number) {
      gsap.killTweensOf(tweened());
      normal.set(-direction.y, direction.x, 0).normalize();
      for (const { side, group, cut } of halves) {
        group.position.copy(pack.group.position);
        group.rotation.copy(pack.group.rotation);
        group.scale.copy(pack.group.scale);
        group.visible = true;
        // the part of the pack on this side of the line
        cut.set(normal.clone().multiplyScalar(side), -offset * side);
      }
      copyLook();
      return normal;
    },
    /** they slide along the cut */
    part(distance: number, duration: number) {
      for (const { side, group } of halves) {
        gsap.to(group.position, {
          x: group.position.x + normal.x * side * distance,
          y: group.position.y + normal.y * side * distance,
          duration,
          ease: 'expo.out'
        });
      }
    },
    /** the blast throws them out of the screen */
    fling() {
      gsap.killTweensOf(tweened());
      for (const { side, group } of halves) {
        gsap.to(group.position, {
          x: group.position.x + normal.x * side * 5 + side * 3.5,
          y: group.position.y + normal.y * side * 5,
          z: 5.5,
          duration: 0.75,
          ease: 'power2.out',
          onComplete: () => {
            group.visible = false;
          }
        });
        gsap.to(group.rotation, {
          x: side * 5,
          y: side * -4,
          z: side * 3,
          duration: 0.75,
          ease: 'power1.out'
        });
      }
    },
    /** the cut follows the halves as they move */
    update() {
      for (const { group, plane, cut } of halves) {
        if (!group.visible) continue;
        group.updateMatrixWorld();
        plane.copy(cut).applyMatrix4(group.matrixWorld);
      }
    },
    dispose() {
      gsap.killTweensOf(tweened());
      halves.forEach(({ materials }) =>
        materials.forEach(({ material }) => material.dispose())
      );
    }
  };
};
