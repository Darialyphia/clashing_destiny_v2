import * as THREE from 'three';
import { createPackBackTexture, seededRandom } from './textures';

export const PACK_WIDTH = 1.5;
export const PACK_HEIGHT = 1.55;
const PACK_DEPTH = 0.12;
/** Where the tear-off strip starts, as a fraction of the pack's height. */
const STRIP_START = 0.86;

/** How far the pillow bulges at a point of the pack: full in the middle, flat on the crimped edges. */
const bulgeAt = (x: number, y: number) => {
  const nx = x / (PACK_WIDTH / 2);
  const ny = y / (PACK_HEIGHT / 2);
  return PACK_DEPTH * (1 - nx ** 4) * (1 - ny ** 8);
};

/** One face of a slice of the pillow, between two heights given as fractions of the pack's height. */
const createPillowFace = (from: number, to: number, side: 1 | -1) => {
  const segments = Math.max(2, Math.round(28 * (to - from)));
  const geometry = new THREE.PlaneGeometry(PACK_WIDTH, 1, 28, segments);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const v = from + uv.getY(i) * (to - from);
    const x = position.getX(i);
    const y = (v - 0.5) * PACK_HEIGHT;
    uv.setY(i, v);
    position.setXYZ(i, x, y, side * bulgeAt(x, y));
  }
  // mirroring the back face flips its winding, so it faces backwards and its image reads the right way
  if (side === -1) geometry.scale(-1, 1, 1);
  geometry.computeVertexNormals();
  return geometry;
};

/** Jagged cracks of light running from the middle of the pack, on its front. */
const createCracks = () => {
  const random = seededRandom(42);
  const points: number[] = [];
  for (let branch = 0; branch < 9; branch++) {
    let angle = (branch / 9) * Math.PI * 2 + random() * 0.5;
    let x = (random() - 0.5) * 0.2;
    let y = (random() - 0.5) * 0.2;
    for (let step = 0; step < 6; step++) {
      angle += (random() - 0.5) * 1.1;
      const length = 0.08 + random() * 0.1;
      const nextX = THREE.MathUtils.clamp(
        x + Math.cos(angle) * length,
        -PACK_WIDTH * 0.45,
        PACK_WIDTH * 0.45
      );
      const nextY = THREE.MathUtils.clamp(
        y + Math.sin(angle) * length,
        -PACK_HEIGHT * 0.42,
        PACK_HEIGHT * 0.35
      );
      points.push(x, y, bulgeAt(x, y) + 0.006);
      points.push(nextX, nextY, bulgeAt(nextX, nextY) + 0.006);
      x = nextX;
      y = nextY;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(points, 3)
  );
  return geometry;
};

const createFaceMaterial = () =>
  new THREE.MeshStandardMaterial({
    alphaTest: 0.5,
    transparent: true,
    roughness: 0.42,
    metalness: 0.3,
    emissive: new THREE.Color('white'),
    emissiveIntensity: 0
  });

/**
 * The procedural booster pack: a pillow with the pack image on its front, a generated back,
 * and a top strip that tears off.
 */
export const createPackMesh = () => {
  const group = new THREE.Group();
  const frontMaterial = createFaceMaterial();
  const backMaterial = createFaceMaterial();

  const body = new THREE.Group();
  body.add(
    new THREE.Mesh(createPillowFace(0, STRIP_START, 1), frontMaterial),
    new THREE.Mesh(createPillowFace(0, STRIP_START, -1), backMaterial)
  );
  group.add(body);

  // the strip pivots around its own center when it tears off
  const stripCenter = ((STRIP_START + 1) / 2 - 0.5) * PACK_HEIGHT;
  const strip = new THREE.Group();
  for (const side of [1, -1] as const) {
    const geometry = createPillowFace(STRIP_START, 1, side);
    geometry.translate(0, -stripCenter, 0);
    strip.add(
      new THREE.Mesh(geometry, side === 1 ? frontMaterial : backMaterial)
    );
  }
  strip.position.y = stripCenter;
  group.add(strip);

  // a soft light in front of the pack, so it reads outside the spotlight too
  const fillLight = new THREE.PointLight('#fff1dc', 4, 3, 1.5);
  fillLight.position.set(0, 0.3, 1.4);
  group.add(fillLight);

  const crackGeometry = createCracks();
  const crackMaterial = new THREE.LineBasicMaterial({
    color: 'white',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const cracks = new THREE.LineSegments(crackGeometry, crackMaterial);
  body.add(cracks);
  const crackVertexCount = crackGeometry.attributes.position.count;

  const textureCache = new Map<
    string,
    { front: THREE.Texture; back: THREE.Texture }
  >();
  const loader = new THREE.TextureLoader();

  const loadTextures = async (url: string) => {
    const cached = textureCache.get(url);
    if (cached) return cached;
    const front = await loader.loadAsync(url);
    front.colorSpace = THREE.SRGBColorSpace;
    front.magFilter = THREE.NearestFilter;
    const textures = {
      front,
      back: createPackBackTexture(front.image as CanvasImageSource)
    };
    textureCache.set(url, textures);
    return textures;
  };

  const setOpacity = (opacity: number) => {
    frontMaterial.opacity = backMaterial.opacity = opacity;
  };

  /** How charged the pack is, from 0 to 1: it glows and cracks open. */
  const setEnergy = (
    energy: number,
    color: THREE.Color,
    { hasCracks = true }: { hasCracks?: boolean } = {}
  ) => {
    frontMaterial.emissive.copy(color);
    backMaterial.emissive.copy(color);
    frontMaterial.emissiveIntensity = backMaterial.emissiveIntensity =
      energy * 0.6;
    crackMaterial.color.copy(color).multiplyScalar(1 + energy * 3);
    crackMaterial.opacity = hasCracks && energy > 0.15 ? 1 : 0;
    const visible = Math.floor(
      THREE.MathUtils.clamp((energy - 0.15) / 0.75, 0, 1) *
        (crackVertexCount / 2)
    );
    crackGeometry.setDrawRange(0, visible * 2);
  };

  return {
    group,
    body,
    strip,
    frontMaterial,
    backMaterial,
    preload: (url: string) => loadTextures(url).catch(() => undefined),
    async setImage(url: string) {
      const { front, back } = await loadTextures(url);
      frontMaterial.map = frontMaterial.emissiveMap = front;
      backMaterial.map = backMaterial.emissiveMap = back;
      frontMaterial.needsUpdate = backMaterial.needsUpdate = true;
    },
    setOpacity,
    /** Puts the pack back together after a tear or a reseal. */
    reset() {
      resetTransforms(group, body, strip, stripCenter);
      setOpacity(1);
      setEnergy(0, new THREE.Color('white'));
    },
    setEnergy,
    dispose() {
      group.traverse(object => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.LineSegments
        ) {
          object.geometry.dispose();
        }
      });
      frontMaterial.dispose();
      backMaterial.dispose();
      crackMaterial.dispose();
      for (const { front, back } of textureCache.values()) {
        front.dispose();
        back.dispose();
      }
    }
  };
};

const resetTransforms = (
  group: THREE.Group,
  body: THREE.Group,
  strip: THREE.Group,
  stripCenter: number
) => {
  group.rotation.set(0, 0, 0);
  group.scale.setScalar(1);
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  body.scale.setScalar(1);
  strip.position.set(0, stripCenter, 0);
  strip.rotation.set(0, 0, 0);
};

export type PackMesh = ReturnType<typeof createPackMesh>;
