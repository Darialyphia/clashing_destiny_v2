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
 * Its glow eases towards the color and intensity it is given, and it comes alive when a pack hovers it.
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

  const runeRing = createRuneRingTexture();
  const runeMaterial = new THREE.MeshBasicMaterial({
    map: runeRing,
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

  // copies of the rune ring rippling outwards while a pack hovers the altar
  const ripples = Array.from({ length: 2 }, () => {
    const material = new THREE.MeshBasicMaterial({
      map: runeRing,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0
    });
    const mesh = new THREE.Mesh(runes.geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = ALTAR_TOP_Y + 0.01;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, material };
  });

  // motes rising from the rim of the rune ring while a pack hovers the altar
  const MOTE_COUNT = 90;
  const MOTE_HEIGHT = 2.6;
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteColors = new Float32Array(MOTE_COUNT * 3);
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(motePositions, 3)
  );
  moteGeometry.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMaterial = new THREE.PointsMaterial({
    map: glowTexture,
    size: 0.16,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const updraft = new THREE.Points(moteGeometry, moteMaterial);
  updraft.frustumCulled = false;
  updraft.visible = false;
  group.add(updraft);
  const motes = Array.from({ length: MOTE_COUNT }, () => ({
    angle: Math.random() * Math.PI * 2,
    radius: ALTAR_RADIUS * (0.55 + Math.random() * 0.4),
    rise: Math.random(),
    speed: 0.35 + Math.random() * 0.5
  }));

  const light = new THREE.PointLight('white', 0, 8, 1.6);
  light.position.y = ALTAR_TOP_Y + 0.8;
  group.add(light);

  const color = new THREE.Color('#9fb0ff');
  const targetColor = color.clone();
  let intensity = 0.3;
  let targetIntensity = 0.3;
  let flare = 0;
  let hover = 0;
  let targetHover = 0;
  let runeAngle = 0;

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
    /** Whether a held pack hovers the altar: the runes spin up, ripple and lift motes. */
    setHover(isHovered: boolean) {
      targetHover = isHovered ? 1 : 0;
    },
    update(time: number, delta: number, reducedMotion: boolean) {
      const ease = 1 - Math.exp(-delta * 4);
      color.lerp(targetColor, ease);
      intensity += (targetIntensity - intensity) * ease;
      flare *= Math.exp(-delta * 3);
      hover += (targetHover - hover) * (1 - Math.exp(-delta * 8));

      const lit = intensity + flare;
      // a faster, stronger heartbeat while hovered
      const pulse =
        1 + Math.sin(time * (2.2 + hover * 4)) * (0.08 + hover * 0.12);
      const motion = reducedMotion ? 0 : hover;
      runeAngle += delta * (0.05 + motion * 0.9);
      runes.rotation.z = runeAngle;
      runes.scale.setScalar(1 + hover * 0.05);
      runeMaterial.color.copy(color).multiplyScalar((0.25 + lit * 1.6) * pulse);

      ripples.forEach(({ mesh, material }, i) => {
        mesh.visible = motion > 0.01;
        if (!mesh.visible) return;
        const progress = (time * 0.9 + i / ripples.length) % 1;
        mesh.scale.setScalar(1 + progress * 0.45);
        mesh.rotation.z = -runeAngle * (1.5 + i);
        material.color.copy(color);
        material.opacity = motion * (1 - progress) ** 1.5 * 0.9;
      });

      updraft.visible = motion > 0.01;
      if (updraft.visible) {
        motes.forEach((mote, i) => {
          mote.rise += delta * mote.speed;
          mote.angle += delta * (0.6 + mote.speed);
          if (mote.rise >= 1) {
            mote.rise = 0;
            mote.angle = Math.random() * Math.PI * 2;
          }
          // drawn inwards as they rise
          const radius = mote.radius * (1 - mote.rise * 0.45);
          motePositions[i * 3] = Math.cos(mote.angle) * radius;
          motePositions[i * 3 + 1] = ALTAR_TOP_Y + mote.rise * MOTE_HEIGHT;
          motePositions[i * 3 + 2] = Math.sin(mote.angle) * radius;
          const brightness = motion * Math.sin(mote.rise * Math.PI) * 1.8;
          moteColors[i * 3] = color.r * brightness;
          moteColors[i * 3 + 1] = color.g * brightness;
          moteColors[i * 3 + 2] = color.b * brightness;
        });
        moteGeometry.attributes.position.needsUpdate = true;
        moteGeometry.attributes.color.needsUpdate = true;
      }

      columnSideMaterial.emissive.copy(color);
      columnSideMaterial.emissiveIntensity = lit * 1.4 * pulse;
      light.color.copy(color);
      light.intensity = lit * (18 + hover * 10);
    }
  };
};

export type Altar = ReturnType<typeof createAltar>;
