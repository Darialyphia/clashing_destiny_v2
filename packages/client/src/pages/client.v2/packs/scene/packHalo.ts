import * as THREE from 'three';
import { gsap } from 'gsap';
import { createPackMesh } from '@/card/components/packV2/scene/packMesh';

const MOST = 9;
const CENTER = new THREE.Vector3(0, 2.7, -1.3);
const RADIUS = { x: 4.4, z: 2.9 };
const SCALE = 0.78;

/** a copy of a pack without its light and its cracks: only the wrapper */
export const cloneWrapper = (group: THREE.Group) => {
  const copy = group.clone(true);
  const extras: THREE.Object3D[] = [];
  copy.traverse(object => {
    if (object instanceof THREE.Light || object instanceof THREE.LineSegments) {
      extras.push(object);
    }
  });
  extras.forEach(object => object.removeFromParent());
  return copy;
};

/** The packs left to open, turning around the altar. */
export const createPackHalo = (scene: THREE.Scene, imageUrl: string) => {
  const template = createPackMesh();
  void template.setImage(imageUrl);
  // lit from within: they float out of the light of the altar
  template.setEnergy(0.85, new THREE.Color('white'), { hasCracks: false });

  const packs = Array.from({ length: MOST }, (_, slot) => {
    const group = cloneWrapper(template.group);
    group.visible = false;
    scene.add(group);
    return { slot, group, isThere: false, presence: 0, hover: 0 };
  });
  type Pack = (typeof packs)[number];
  let turn = 0;
  let time = 0;
  let hovered: Pack | null = null;
  /** 1 around the altar, 0 far away in the dark */
  const spread = { value: 0 };
  /** one leaves its place, for the altar or the hand */
  let taken: Pack | null = null;

  const place = (pack: Pack) => {
    const angle = turn + (pack.slot / MOST) * Math.PI * 2;
    // far away they turn wide, and rise
    const away = 1 - spread.value;
    const reach = 1 + away * 1.3;
    return {
      position: new THREE.Vector3(
        CENTER.x + Math.cos(angle) * RADIUS.x * reach,
        CENTER.y +
          Math.sin(time * 1.1 + pack.slot * 1.7) * 0.12 +
          Math.cos(angle * 2) * 0.12 +
          away * 5,
        CENTER.z + Math.sin(angle) * RADIUS.z * reach - away * 3
      ),
      yaw: Math.cos(angle) * 0.5
    };
  };

  return {
    /** shows as many packs as there are left, up to a full circle */
    setCount(count: number) {
      const there = Math.min(count, MOST);
      let current = packs.filter(pack => pack.isThere).length;
      for (const pack of packs) {
        if (current < there && !pack.isThere) {
          pack.isThere = true;
          current++;
        } else if (current > there && pack.isThere) {
          pack.isThere = false;
          pack.presence = 0;
          current--;
        }
      }
    },
    gather(isGathered: boolean, duration = 1) {
      gsap.killTweensOf(spread);
      gsap.to(spread, {
        value: isGathered ? 1 : 0,
        duration,
        ease: isGathered ? 'expo.out' : 'power2.in'
      });
    },
    /** the pack under a ray, if there is one */
    find(raycaster: THREE.Raycaster) {
      if (spread.value < 0.6) return null;
      const there = packs.filter(pack => pack.isThere && pack !== taken);
      const [hit] = raycaster.intersectObjects(there.map(pack => pack.group));
      if (!hit) return null;
      return (
        there.find(pack => {
          let isInside = false;
          pack.group.traverse(object => {
            isInside ||= object === hit.object;
          });
          return isInside;
        }) ?? null
      );
    },
    /** the one that passes in front of the altar */
    closest() {
      return (
        packs
          .filter(pack => pack.isThere && pack !== taken)
          .sort((a, b) => b.group.position.z - a.group.position.z)[0] ?? null
      );
    },
    hover(pack: Pack | null) {
      hovered = pack;
    },
    /** leaves an empty place, and says where the pack was */
    take(pack: Pack) {
      taken = pack;
      hovered = null;
      // the circle is far away between two packs: the next one falls from the sky
      if (spread.value < 0.6) {
        return { position: new THREE.Vector3(0, 9, -1), yaw: 0, scale: SCALE };
      }
      const { position, rotation, scale } = pack.group;
      return { position: position.clone(), yaw: rotation.y, scale: scale.x };
    },
    /** where the pack that was taken goes back */
    home() {
      return taken
        ? { position: place(taken).position, scale: SCALE }
        : { position: CENTER.clone(), scale: SCALE };
    },
    putBack() {
      if (taken) taken.presence = 1;
      taken = null;
    },
    /** it was opened: its place is free */
    spend() {
      if (taken) {
        taken.isThere = false;
        taken.presence = 0;
      }
      taken = null;
    },
    update(delta: number, isMoving: boolean) {
      time += delta;
      if (isMoving) turn += delta * (hovered ? 0.02 : 0.14);
      for (const pack of packs) {
        const { group } = pack;
        const isShown = pack.isThere && pack !== taken && spread.value > 0.02;
        group.visible = isShown;
        if (!isShown) continue;
        // a new one grows into the circle
        pack.presence += (1 - pack.presence) * (1 - Math.exp(-delta * 4));
        const target = pack === hovered ? 1 : 0;
        pack.hover += (target - pack.hover) * (1 - Math.exp(-delta * 12));
        const { position, yaw } = place(pack);
        group.position.copy(position);
        group.position.z += pack.hover * 0.5;
        group.position.y += pack.hover * 0.15;
        group.rotation.set(
          0,
          yaw * (1 - pack.hover),
          Math.sin(time * 0.9 + pack.slot) * 0.05
        );
        group.scale.setScalar(
          SCALE *
            pack.presence *
            (1 + pack.hover * 0.22) *
            Math.min(1, 0.2 + spread.value)
        );
      }
    },
    dispose() {
      gsap.killTweensOf(spread);
      template.dispose();
    }
  };
};
