import * as THREE from 'three';
import backgroundUrl from '@/assets/backgrounds/pack-opening.png';
import { seededRandom } from './textures';

/** The backdrop's dominant hue: shown until it loads, and what the distance fades into. */
const BACKGROUND = '#1d1b3d';

const LIGHT_CONE_VERTEX = /* glsl */ `
  uniform float uHeight;
  varying float vHeight;
  varying float vFacing;
  void main() {
    vHeight = position.y / uHeight + 0.5;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vec3 worldNormal = normalize(mat3(modelMatrix) * normal);
    vec3 toCamera = normalize(cameraPosition - worldPosition.xyz);
    vFacing = abs(dot(worldNormal, toCamera));
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const LIGHT_CONE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying float vHeight;
  varying float vFacing;
  void main() {
    // soft edges, brighter towards the source, slowly shimmering
    float edges = pow(vFacing, 2.5);
    float falloff = smoothstep(0.0, 0.35, vHeight) * mix(0.55, 1.0, vHeight);
    float shimmer = 0.85 + 0.15 * sin(uTime * 0.7 + vHeight * 9.0);
    gl_FragColor = vec4(uColor, edges * falloff * shimmer * uIntensity);
  }
`;

/** The dark backdrop: the painted hall, fog, the light pool on the floor, the volumetric light from above and the dust motes. */
export const createAtmosphere = (
  scene: THREE.Scene,
  glowTexture: THREE.Texture,
  { reducedMotion }: { reducedMotion: () => boolean }
) => {
  scene.background = new THREE.Color(BACKGROUND);
  scene.fog = new THREE.FogExp2(BACKGROUND, 0.05);

  // the painted hall behind the altar, covering the screen whatever its shape
  let aspect = 1;
  const backdrop = new THREE.TextureLoader().load(backgroundUrl, () => {
    fitBackdrop();
    scene.background = backdrop;
  });
  backdrop.colorSpace = THREE.SRGBColorSpace;
  const fitBackdrop = () => {
    const image = backdrop.image as HTMLImageElement | undefined;
    if (!image?.width) return;
    const imageAspect = image.width / image.height;
    if (aspect > imageAspect) {
      backdrop.repeat.set(1, imageAspect / aspect);
    } else {
      backdrop.repeat.set(aspect / imageAspect, 1);
    }
    backdrop.offset.set(
      (1 - backdrop.repeat.x) / 2,
      (1 - backdrop.repeat.y) / 2
    );
  };

  // only the light falling on the floor shows, added over the painted floor,
  // fading out softly around the altar so it leaves no edge on the painting
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(10, 64),
    new THREE.MeshStandardMaterial({
      color: '#14111c',
      map: glowTexture,
      roughness: 1,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const random = seededRandom(21);

  const ambient = new THREE.AmbientLight('#3a3158', 1.1);
  scene.add(ambient);
  const rim = new THREE.DirectionalLight('#6b4fd8', 1.2);
  rim.position.set(-4, 6, -6);
  scene.add(rim);

  const spot = new THREE.SpotLight('#ffe9c4', 260, 20, 0.38, 0.65, 1.6);
  spot.position.set(0, 12, 1);
  spot.target.position.set(0, 1, 0);
  scene.add(spot, spot.target);

  const coneHeight = 11;
  const coneMaterial = new THREE.ShaderMaterial({
    vertexShader: LIGHT_CONE_VERTEX,
    fragmentShader: LIGHT_CONE_FRAGMENT,
    uniforms: {
      uHeight: { value: coneHeight },
      uColor: { value: new THREE.Color('#ffe2b0') },
      uIntensity: { value: 0.22 },
      uTime: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 2.9, coneHeight, 48, 1, true),
    coneMaterial
  );
  cone.position.y = coneHeight / 2;
  scene.add(cone);

  const MOTE_COUNT = 450;
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    motePositions[i * 3] = (random() - 0.5) * 16;
    motePositions[i * 3 + 1] = random() * 9;
    motePositions[i * 3 + 2] = (random() - 0.5) * 12 - 1;
    moteSeeds[i] = random() * Math.PI * 2;
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(motePositions, 3)
  );
  const motes = new THREE.Points(
    moteGeometry,
    new THREE.PointsMaterial({
      map: glowTexture,
      color: '#ffe8c8',
      size: 0.07,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  scene.add(motes);

  const lit = {
    ambient: ambient.intensity,
    rim: rim.intensity,
    spot: spot.intensity,
    cone: coneMaterial.uniforms.uIntensity.value as number,
    motes: motes.material.opacity
  };

  return {
    /** Fits the backdrop to the screen's width over height. */
    resize(nextAspect: number) {
      aspect = nextAspect;
      fitBackdrop();
    },
    /** Dims the environment, from 0 (fully lit) to 1 (dark), e.g. for a legendary reveal. */
    setDim(amount: number) {
      const light = 1 - amount;
      ambient.intensity = lit.ambient * light;
      rim.intensity = lit.rim * light;
      spot.intensity = lit.spot * light;
      coneMaterial.uniforms.uIntensity.value = lit.cone * light;
      motes.material.opacity = lit.motes * (1 - amount * 0.6);
      scene.backgroundIntensity = 1 - amount * 0.75;
    },
    dispose() {
      backdrop.dispose();
    },
    update(time: number, delta: number) {
      coneMaterial.uniforms.uTime.value = time;
      // dust drifts slowly upwards and sways
      const speed = reducedMotion() ? 0.3 : 1;
      for (let i = 0; i < MOTE_COUNT; i++) {
        const seed = moteSeeds[i];
        motePositions[i * 3] += Math.sin(time * 0.3 + seed) * 0.002 * speed;
        motePositions[i * 3 + 1] += (0.05 + (seed % 1) * 0.05) * delta * speed;
        motePositions[i * 3 + 2] += Math.cos(time * 0.2 + seed) * 0.002 * speed;
        if (motePositions[i * 3 + 1] > 9) motePositions[i * 3 + 1] = 0;
      }
      moteGeometry.attributes.position.needsUpdate = true;
    }
  };
};
