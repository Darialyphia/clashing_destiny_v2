import * as THREE from 'three';
import {
  createRuneBandTexture,
  createRuneRingTexture,
  createStoneTexture
} from './textures';

export const ALTAR_TOP_Y = 1.23;
export const ALTAR_RADIUS = 1.75;

/**
 * The rune-carved altar in the middle of the scene: the drop zone.
 * Its glow eases towards the color and intensity it is given.
 */
export const createAltar = (glowTexture: THREE.Texture) => {
  const group = new THREE.Group();
  const stone = createStoneTexture();
  const runeBand = createRuneBandTexture();
  runeBand.wrapS = THREE.RepeatWrapping;
  runeBand.repeat.set(2, 1);

  const stoneMaterial = new THREE.MeshStandardMaterial({
    map: stone,
    roughness: 0.92,
    metalness: 0.05
  });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.55, 0.35, 64),
    stoneMaterial
  );
  base.position.y = 0.175;
  group.add(base);

  const columnSideMaterial = new THREE.MeshStandardMaterial({
    map: stone,
    roughness: 0.9,
    emissive: new THREE.Color('white'),
    emissiveMap: runeBand,
    emissiveIntensity: 0
  });
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.65, 0.7, 64),
    [columnSideMaterial, stoneMaterial, stoneMaterial]
  );
  column.position.y = 0.35 + 0.35;
  group.add(column);

  const slab = new THREE.Mesh(
    new THREE.CylinderGeometry(ALTAR_RADIUS, 1.6, 0.18, 64),
    stoneMaterial
  );
  slab.position.y = ALTAR_TOP_Y - 0.09;
  group.add(slab);

  const runeMaterial = new THREE.MeshBasicMaterial({
    map: createRuneRingTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: new THREE.Color('white')
  });
  const runes = new THREE.Mesh(
    new THREE.PlaneGeometry(ALTAR_RADIUS * 1.9, ALTAR_RADIUS * 1.9),
    runeMaterial
  );
  runes.rotation.x = -Math.PI / 2;
  runes.position.y = ALTAR_TOP_Y + 0.005;
  group.add(runes);

  const haloMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true
  });
  const halo = new THREE.Sprite(haloMaterial);
  halo.position.y = ALTAR_TOP_Y + 0.3;
  halo.scale.set(6, 3, 1);
  group.add(halo);

  const light = new THREE.PointLight('white', 0, 8, 1.6);
  light.position.y = ALTAR_TOP_Y + 0.8;
  group.add(light);

  const color = new THREE.Color('#9fb0ff');
  const targetColor = color.clone();
  let intensity = 0.3;
  let targetIntensity = 0.3;
  let flare = 0;

  return {
    group,
    /** Eases the glow towards a color and an intensity, 0 being dormant and 1 fully lit. */
    setGlow(nextColor: THREE.ColorRepresentation, nextIntensity: number) {
      targetColor.set(nextColor);
      targetIntensity = nextIntensity;
    },
    /** A brief flare on top of the glow, e.g. when the cards are sucked in. */
    flare(amount = 1) {
      flare = Math.max(flare, amount);
    },
    update(time: number, delta: number) {
      const ease = 1 - Math.exp(-delta * 4);
      color.lerp(targetColor, ease);
      intensity += (targetIntensity - intensity) * ease;
      flare *= Math.exp(-delta * 3);

      const lit = intensity + flare;
      const pulse = 1 + Math.sin(time * 2.2) * 0.08;
      runes.rotation.z = time * 0.05;
      runeMaterial.color.copy(color).multiplyScalar((0.25 + lit * 1.6) * pulse);
      columnSideMaterial.emissive.copy(color);
      columnSideMaterial.emissiveIntensity = lit * 1.4 * pulse;
      haloMaterial.color.copy(color);
      haloMaterial.opacity = Math.min(1, 0.1 + lit * 0.55);
      halo.scale.set(5 + lit * 3, 2.5 + lit * 1.5, 1);
      light.color.copy(color);
      light.intensity = lit * 18;
    }
  };
};

export type Altar = ReturnType<typeof createAltar>;
