import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { gsap } from 'gsap';
import type { Rarity } from '@game/engine/src/card/card.enums';
import { assets } from '@/assets';
import {
  ALTAR_RADIUS,
  ALTAR_TOP_Y,
  createAltar
} from '@/card/components/packV2/scene/altar';
import { createAtmosphere } from '@/card/components/packV2/scene/atmosphere';
import { createPackMesh } from '@/card/components/packV2/scene/packMesh';
import {
  createEnergyField,
  createSparkBurst
} from '@/card/components/packV2/scene/particles';
import { createRevealFx } from '@/card/components/packV2/scene/revealFx';
import { createGlowTexture } from '@/card/components/packV2/scene/textures';
import { rarityColor } from '@/card/components/packV2/rarityColor';
import {
  revealRarity,
  type CardReveal
} from '@/card/components/packV2/revealLadder';
import { createBlast } from './blast';
import { createDebris } from './debris';
import { createImpactPass } from './impactPass';
import { createLightning } from './lightning';
import { createPackHalo } from './packHalo';
import { createRift } from './rift';
import { createRuneCage } from './runeCage';
import { createSlash } from './slash';
import { createSlicedPack } from './slicedPack';
import { createSummon } from './summon';

export type ScreenPoint = { x: number; y: number };
export type Slash = { from: ScreenPoint; to: ScreenPoint };

const NEUTRAL = new THREE.Color('#7f95ff');
const WHITE = new THREE.Color('white');
/** light over light turns pale: the scene needs a deeper colour than the cards */
const lightOf = (rarity: Rarity) => {
  const color = new THREE.Color(rarityColor(rarity));
  const { h, s, l } = color.getHSL({ h: 0, s: 0, l: 0 });
  return color.setHSL(h, s, Math.min(l, 0.5));
};
/** where the pack hangs while it charges, above the altar */
const PACK_POINT = new THREE.Vector3(0, ALTAR_TOP_Y + 1.35, 0.25);
/** the held pack and the cards are in front of the altar */
const FRONT_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.5);
const PACK_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PACK_POINT.z);
const DRAG_TILT = 0.06;
const MAX_DRAG_TILT = 0.7;
const BASE_BLOOM = 0.62;
const BLOOM_THRESHOLD = 0.72;
/** how wide the rift opens for each strike */
const RIFT = [0.24, 0.44, 0.7, 1];
const RAINBOW = [0, 45, 110, 180, 220, 285].map(hue =>
  new THREE.Color().setHSL(hue / 360, 1, 0.62)
);

/** where the camera stands and looks. `z` is added to the distance that fits the altar */
const SHOTS = {
  above: { x: 0, y: 8.5, z: 6.5, lookY: 4.6, fov: 38 },
  wide: { x: 0, y: 3.3, z: 0, lookY: 2.1, fov: 38 },
  charge: { x: 0, y: 2.75, z: -1.5, lookY: 2.4, fov: 38 },
  close: { x: 0, y: 2.5, z: -3, lookY: 2.5, fov: 36 },
  hero: { x: 0, y: 1.6, z: -2.1, lookY: 1.9, fov: 40 }
};
type Shot = keyof typeof SHOTS;

const later = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));
const spread = (amount: number) => (Math.random() - 0.5) * 2 * amount;

type PackState =
  | { name: 'away' }
  | { name: 'held'; target: THREE.Vector3; velocity: THREE.Vector3 }
  | { name: 'flying' }
  | { name: 'charging' }
  | { name: 'ready' };

/**
 * The ritual of opening a pack: the altar and its hall from the opener of the game, with a
 * rift, lightning, a blade and a summoned minion on top. It only plays what it is told to:
 * see usePackRitual.ts for the order of things.
 */
export class RitualScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private impact = createImpactPass();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  private clock = new THREE.Clock();
  private glowTexture = createGlowTexture();
  private altar = createAltar(this.glowTexture);
  private atmosphere: ReturnType<typeof createAtmosphere>;
  private rift = createRift(this.scene);
  private debris = createDebris(this.scene);
  private pack = createPackMesh();
  private halves = createSlicedPack(this.scene, this.pack);
  private halo: ReturnType<typeof createPackHalo>;
  private packGlow: THREE.Sprite;
  private cage = createRuneCage(this.scene);
  private energyField = createEnergyField(this.glowTexture);
  private sparks = createSparkBurst(this.glowTexture);
  private embers = createSparkBurst(this.glowTexture);
  private lightning = createLightning(this.scene);
  private blast = createBlast(this.scene, ALTAR_TOP_Y - 0.1);
  private revealFx = createRevealFx(this.scene, this.glowTexture);
  private slashFx = createSlash(this.scene);
  private summoned = createSummon(this.scene);
  private resizeObserver: ResizeObserver;

  private packState: PackState = { name: 'away' };
  private energy = 0;
  private energyTarget = 0;
  /** the strikes taken so far: how wild the storm is */
  private stage = 0;
  private nextArc = 0;
  private color = NEUTRAL.clone();
  private colorTarget = NEUTRAL.clone();
  private isAltarHovered = false;
  private altarRarity: Rarity | null = null;
  private shot = { ...SHOTS.above };
  private distance = 9.5;
  private pointer = new THREE.Vector2();
  private sway = new THREE.Vector2();
  /** tweened by gsap */
  private live = { timeScale: 1, dim: 0, nudge: 0, fovKick: 0, energyFade: 1 };
  private shake = 0;
  private time = 0;
  private isDisposed = false;
  private ready: Promise<void>;

  constructor(
    private container: HTMLElement,
    private options: { icon: string; reducedMotion: () => boolean }
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // the halves of a pack are the same pack, each hidden on one side of the cut
    this.renderer.localClippingEnabled = true;
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.atmosphere = createAtmosphere(this.scene, this.glowTexture, options);
    this.scene.add(this.altar.group);

    const imageUrl = assets[`ui/packs/${options.icon}`].path;
    const imageLoaded = this.pack.setImage(imageUrl);
    this.pack.group.visible = false;
    // the art of the pack is narrower than its image: the cracks stay on it
    this.pack.body.children
      .filter(child => child instanceof THREE.LineSegments)
      .forEach(cracks => cracks.scale.set(0.68, 1, 1));
    this.scene.add(this.pack.group);
    this.halo = createPackHalo(this.scene, imageUrl);

    this.packGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0
      })
    );
    this.packGlow.position.z = -0.2;
    this.packGlow.renderOrder = -1;
    this.pack.group.add(this.packGlow);
    this.embers.points.material.size = 0.24;
    this.scene.add(
      this.energyField.points,
      this.sparks.points,
      this.embers.points
    );

    // glows are light in the air: the altar doesn't cut through them
    this.scene.traverse(object => {
      if (object instanceof THREE.Sprite) object.material.depthTest = false;
    });

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      BASE_BLOOM,
      0.55,
      BLOOM_THRESHOLD
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.impact.pass);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.ready = imageLoaded.then(() => this.prepare());
  }

  /**
   * Compiles every effect before the first frame, so that none of them makes the show stutter the
   * first time it is seen.
   */
  private async prepare() {
    if (this.isDisposed) return;
    const { renderer, scene, camera, halves } = this;
    const { group } = this.pack;
    // the player can be quick enough to have picked one up already
    const { visible } = group;
    const pending: Promise<unknown>[] = [];
    const target = renderer.getRenderTarget();
    // what is compiled depends on where it is drawn, and on how many lights there are: the pack
    // has one of its own
    renderer.setRenderTarget(this.composer.renderTarget1);
    for (const isPackVisible of [true, false]) {
      group.visible = isPackVisible;
      pending.push(renderer.compileAsync(scene, camera));
    }
    // they are only there once the pack is not
    pending.push(halves.prepare(renderer, camera));
    group.visible = visible;
    renderer.setRenderTarget(target);
    await Promise.all(pending);
    if (this.isDisposed) return;
    this.drawAll();
    renderer.setAnimationLoop(() => this.tick());
  }

  /** draws everything once, in the dark: a part of the work is only done on the first draw */
  private drawAll() {
    const { group } = this.pack;
    const { visible } = group;
    this.impact.uniforms.uBlack.value = 1;
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse(object => {
      if (!object.visible) hidden.push(object);
    });
    hidden.forEach(object => (object.visible = true));
    for (const isPackVisible of [true, false]) {
      group.visible = isPackVisible;
      this.composer.render(0);
    }
    hidden.forEach(object => (object.visible = false));
    group.visible = visible;
  }

  private get isStill() {
    return this.options.reducedMotion();
  }

  // --- the camera and the screen ------------------------------------------------------

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.impact.uniforms.uAspect.value = this.camera.aspect;
    this.atmosphere.resize(this.camera.aspect);
    // back away on narrow screens so the altar still fits
    this.distance = 9.5 * Math.max(1, 1.4 / this.camera.aspect);
    this.placeCamera();
  }

  private placeCamera() {
    const { x, y, z, lookY, fov } = this.shot;
    const jitter = this.isStill ? 0 : this.shake;
    this.camera.position.set(
      x + this.sway.x * 0.45 + spread(jitter),
      y - this.sway.y * 0.22 + spread(jitter),
      this.distance + z + this.live.nudge
    );
    this.camera.lookAt(this.sway.x * 0.1, lookY, 0);
    this.camera.rotateZ(spread(jitter * 0.05));
    this.camera.fov = fov + this.live.fovKick;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private toShot(name: Shot, duration: number, ease = 'power2.inOut') {
    gsap.killTweensOf(this.shot);
    gsap.to(this.shot, {
      ...SHOTS[name],
      duration: this.isStill ? 0 : duration,
      ease
    });
  }

  /** the pointer over the window, from -0.5 to 0.5: the camera leans with it */
  lookTowards(x: number, y: number) {
    if (!this.isStill) this.pointer.set(x, y);
  }

  private toScreen(point: THREE.Vector3): ScreenPoint {
    const rect = this.container.getBoundingClientRect();
    const { x, y } = this.toUv(point);
    return {
      x: rect.left + x * rect.width,
      y: rect.top + (1 - y) * rect.height
    };
  }

  /** from 0 to 1, from the bottom left: what the shaders use */
  private toUv(point: THREE.Vector3) {
    const { x, y } = point.clone().project(this.camera);
    return { x: (x + 1) / 2, y: (y + 1) / 2 };
  }

  private raycasterAt({ x, y }: ScreenPoint) {
    const rect = this.container.getBoundingClientRect();
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(
      new THREE.Vector2(
        ((x - rect.left) / rect.width) * 2 - 1,
        -((y - rect.top) / rect.height) * 2 + 1
      ),
      this.camera
    );
    return raycaster;
  }

  private toPlane(point: ScreenPoint, plane: THREE.Plane) {
    const at = new THREE.Vector3();
    this.raycasterAt(point).ray.intersectPlane(plane, at);
    return at;
  }

  /** where the pack hangs on screen, and how large it is */
  get packOnScreen() {
    const center = this.toScreen(PACK_POINT);
    const edge = this.toScreen(
      PACK_POINT.clone().add(new THREE.Vector3(0.75, 0.78, 0))
    );
    return {
      ...center,
      width: (edge.x - center.x) * 2,
      height: (center.y - edge.y) * 2
    };
  }

  get altarOnScreen() {
    return this.toScreen(new THREE.Vector3(0, ALTAR_TOP_Y, 0));
  }

  isOverAltar(point: ScreenPoint) {
    const center = this.altarOnScreen;
    const edge = this.toScreen(new THREE.Vector3(ALTAR_RADIUS, ALTAR_TOP_Y, 0));
    const top = this.toScreen(
      PACK_POINT.clone().add(new THREE.Vector3(0, 1.2, 0))
    );
    const bottom = this.toScreen(new THREE.Vector3(0, 0, ALTAR_RADIUS));
    return (
      Math.abs(point.x - center.x) <= Math.abs(edge.x - center.x) * 1.25 &&
      point.y >= top.y &&
      point.y <= bottom.y
    );
  }

  // --- the packs around the altar -----------------------------------------------------

  /** the camera comes down on the altar, and the packs gather around it */
  async arrive() {
    await this.ready;
    if (this.isDisposed) return;
    this.toShot('wide', 1.9, 'expo.inOut');
    this.impact.to('uBlack', 0, 0.9, { from: 1, ease: 'power1.out' });
    this.halo.gather(true, this.isStill ? 0 : 2.2);
    if (this.isStill) return;
    this.rift.open(0.55, 1.4);
    this.rift.flare(0.8, 2.4);
    void later(1500).then(() => {
      if (this.packState.name === 'away')
        this.rift.open(0.2, 1.6, 'power2.out');
      this.altar.flare(1);
    });
  }

  setPackCount(count: number) {
    this.halo.setCount(count);
  }

  /** whether there is a pack under the pointer. It comes forward */
  hoverPack(point: ScreenPoint) {
    const found = this.halo.find(this.raycasterAt(point));
    this.halo.hover(found);
    return !!found;
  }

  gather(isGathered: boolean) {
    this.halo.gather(isGathered, isGathered ? 1.4 : 0.9);
  }

  private takePack(taken: {
    position: THREE.Vector3;
    yaw: number;
    scale: number;
  }) {
    const { group } = this.pack;
    gsap.killTweensOf([group.position, group.rotation, group.scale]);
    this.pack.reset();
    this.energy = this.energyTarget = 0;
    group.position.copy(taken.position);
    group.rotation.y = taken.yaw;
    group.scale.setScalar(taken.scale);
    group.visible = true;
  }

  /** picks up the pack under the pointer. False when there is none */
  grab(point: ScreenPoint) {
    const found = this.halo.find(this.raycasterAt(point));
    if (!found) return false;
    this.takePack(this.halo.take(found));
    gsap.to(this.pack.group.scale, {
      x: 0.85,
      y: 0.85,
      z: 0.85,
      duration: 0.25,
      ease: 'back.out(2)'
    });
    this.packState = {
      name: 'held',
      target: this.toPlane(point, FRONT_PLANE),
      velocity: new THREE.Vector3()
    };
    return true;
  }

  dragTo(point: ScreenPoint) {
    if (this.packState.name !== 'held') return;
    this.packState.target.copy(this.toPlane(point, FRONT_PLANE));
    this.setAltarHover(this.isOverAltar(point));
  }

  private setAltarHover(isHovered: boolean) {
    if (isHovered === this.isAltarHovered) return;
    this.isAltarHovered = isHovered;
    this.altar.setHover(isHovered);
    if (!isHovered || this.isStill) return;
    this.altar.flare(0.7);
    this.sparks.emit(
      new THREE.Vector3(0, ALTAR_TOP_Y + 0.1, 0),
      NEUTRAL,
      45,
      3
    );
  }

  /** the held pack goes back to its place in the circle */
  async putBack() {
    if (this.packState.name !== 'held') return;
    this.packState = { name: 'flying' };
    this.setAltarHover(false);
    const { group } = this.pack;
    const { position, scale } = this.halo.home();
    gsap.to(group.rotation, { x: 0, y: 0, z: 0, duration: 0.45 });
    gsap.to(group.scale, { x: scale, y: scale, z: scale, duration: 0.45 });
    await gsap.to(group.position, {
      x: position.x,
      y: position.y,
      z: position.z,
      duration: 0.45,
      ease: 'power2.inOut'
    });
    group.visible = false;
    this.halo.putBack();
    this.packState = { name: 'away' };
  }

  // --- the charge ---------------------------------------------------------------------

  /** the pack flies to the altar, from the hand or from the circle, and is slammed onto it */
  async place() {
    if (this.packState.name !== 'held') {
      const next = this.halo.closest();
      this.takePack(
        next
          ? this.halo.take(next)
          : { position: new THREE.Vector3(0, 8, 0), yaw: 0, scale: 0.7 }
      );
    }
    this.packState = { name: 'flying' };
    this.halo.spend();
    this.setAltarHover(false);
    this.color.copy(NEUTRAL);
    this.colorTarget.copy(NEUTRAL);
    this.altarRarity = null;
    this.stage = 0;
    this.live.energyFade = 1;

    const { group } = this.pack;
    const duration = this.isStill ? 0.2 : 0.42;
    gsap.to(group.scale, { x: 1.12, y: 1.12, z: 1.12, duration });
    gsap.to(group.rotation, {
      x: 0,
      y: this.isStill ? 0 : Math.PI * 2,
      z: 0,
      duration: duration * 1.1,
      ease: 'power2.out'
    });
    gsap.to(group.position, {
      x: PACK_POINT.x,
      y: PACK_POINT.y,
      z: PACK_POINT.z,
      duration,
      ease: 'power3.in'
    });
    await later(duration * 1000);
    group.rotation.y = 0;
    this.packState = { name: 'charging' };
  }

  /**
   * Lightning strikes the pack, and leaves it the colour of a rarity. The first strike, 0, only
   * wakes it up.
   */
  strike(stage: number, rarity: Rarity | null) {
    this.stage = stage;
    this.colorTarget.copy(rarity ? lightOf(rarity) : NEUTRAL);
    this.altarRarity = rarity;
    // the strike of a rarity is seen at once, not faded into
    if (rarity) this.color.copy(this.colorTarget);
    this.energyTarget = 0.32 + stage * 0.2;
    this.rift.open(RIFT[stage]);
    if (this.isStill) return;

    const color = this.color.clone();
    const at = this.pack.group.position.clone();
    this.cage.lock(stage);
    this.cage.setSpeed(1 + stage * 0.8);
    this.rift.flare(0.6 + stage * 0.5);
    this.debris.jolt(1 + stage * 0.9);
    this.altar.flare(0.9 + stage * 0.6);
    this.blast.ring(color, 6 + stage * 3);
    this.sparks.emit(at, color, 60 + stage * 50, 3 + stage);
    this.sparks.emit(at, WHITE, 40, 2.5 + stage);
    this.revealFx.flash(at, WHITE, 3 + stage, 0.3);
    this.revealFx.flash(at, color, 6 + stage * 2.5, 0.7);
    this.pulseBloom(1.3 + stage * 0.35, 0.7);
    this.impact.wave(this.toUv(at), 0.018 + stage * 0.012);
    this.impact.to('uSplit', 0, 0.5, { from: 0.01 + stage * 0.012 });
    this.impact.to('uBlur', 0, 0.35, { from: 0.03 + stage * 0.035 });
    this.shake = 0.05 + stage * 0.06;
    this.kick(-0.25 - stage * 0.15, 0.6);
    this.toShot(stage >= 2 ? 'close' : 'charge', 1.4 - stage * 0.2);

    // from the rift, down through the pack
    const bolts = stage ? 1 + stage : 0;
    for (let i = 0; i < bolts; i++) {
      this.lightning.strike(
        new THREE.Vector3(spread(5.5), 8.5, -3),
        at,
        color,
        { width: 0.09 + stage * 0.05, life: 0.35 + stage * 0.07 }
      );
    }
    if (stage) {
      for (let i = 0; i < 2 + stage; i++) this.arc(color, 0.055);
    }
  }

  /** a small bolt from the pack to something around it */
  private arc(color: THREE.Color, width = 0.035) {
    const from = this.pack.group.position;
    const angle = Math.random() * Math.PI * 2;
    const reach = 1.8 + Math.random() * 1.7;
    this.lightning.strike(
      from,
      new THREE.Vector3(
        from.x + Math.cos(angle) * reach * 1.2,
        Math.max(0.1, from.y + Math.sin(angle) * reach),
        from.z + spread(0.8)
      ),
      color,
      { width, life: 0.16 + Math.random() * 0.14, jag: 0.2, branches: 1 }
    );
  }

  /** the pack could not be opened: its light goes out, and it leaves the altar */
  async giveBack() {
    const { group } = this.pack;
    this.packState = { name: 'flying' };
    this.cage.release(false);
    this.rest();
    const { position } = this.halo.home();
    const duration = this.isStill ? 0.2 : 0.6;
    gsap.to(group.rotation, { x: 0, y: 0, z: 0, duration });
    gsap.to(group.scale, { x: 0, y: 0, z: 0, duration, ease: 'power2.in' });
    await gsap.to(group.position, {
      x: position.x,
      y: position.y,
      z: position.z,
      duration,
      ease: 'power2.inOut'
    });
    group.visible = false;
    this.packState = { name: 'away' };
  }

  /** the light goes out, and with it the sound: something is coming */
  blackout(duration: number) {
    if (this.isStill) return;
    this.impact.to('uBlack', 0.93, 0.08);
    void later(duration).then(() => this.impact.to('uBlack', 0, 0.05));
  }

  /** time slows down around the full pack, until it is cut */
  hold() {
    this.packState = { name: 'ready' };
    this.energyTarget = 1;
    if (this.isStill) return;
    this.toShot('close', 0.7, 'power2.out');
    gsap.to(this.live, { timeScale: 0.4, duration: 0.5 });
    this.impact.to('uVignette', 0.75, 0.6);
  }

  // --- the cut ------------------------------------------------------------------------

  /** the blade follows the pointer */
  trail(point: ScreenPoint) {
    if (!this.isStill) {
      this.slashFx.trailTo(this.toPlane(point, FRONT_PLANE), this.color);
    }
  }

  /** cuts the pack in two, then lets it burst. Resolves when the cards come out */
  async cut(slash: Slash | null) {
    const center = this.pack.group.position.clone();
    const angle = -0.25 - Math.random() * 0.5;
    const from = slash ? this.toPlane(slash.from, PACK_PLANE) : null;
    const to = slash ? this.toPlane(slash.to, PACK_PLANE) : null;
    const direction =
      from && to && from.distanceTo(to) > 0.2
        ? to.clone().sub(from).normalize()
        : new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
    const normal = new THREE.Vector3(-direction.y, direction.x, 0);
    // how far from the middle of the pack it passes. Both halves keep a fair share
    const offset = from
      ? THREE.MathUtils.clamp(from.clone().sub(center).dot(normal), -0.35, 0.35)
      : 0;

    this.packState = { name: 'away' };
    this.halves.cut(direction, offset);
    this.pack.group.visible = false;
    if (this.isStill) {
      this.halves.fling();
      this.release();
      return;
    }

    // everything stops for an instant
    gsap.killTweensOf(this.live);
    this.live.timeScale = 0;
    this.slashFx.play(
      center.clone().addScaledVector(normal, offset),
      direction,
      this.color
    );
    this.impact.uniforms.uTint.value.copy(this.color).lerp(WHITE, 0.45);
    this.impact.to('uNegative', 1, 0);
    this.shake = 0.1;
    await later(90);
    this.impact.to('uNegative', 0, 0.05);
    await later(90);
    // light comes out of the cut
    this.live.timeScale = 0.12;
    this.halves.part(0.09, 0.4);
    this.revealFx.flash(center, this.color, 6, 0.6);
    this.impact.to('uBlur', 0.12, 0.3, { from: 0, ease: 'power2.in' });
    await later(320);
    this.halves.fling();
    this.release();
  }

  private release() {
    const color = this.color.clone();
    const center = PACK_POINT;
    const { stage } = this;
    gsap.killTweensOf(this.live);
    Object.assign(this.live, { timeScale: 1, energyFade: 1 });
    gsap.to(this.live, { energyFade: 0, duration: 0.5 });
    this.energyTarget = 0;
    this.rift.open(0.3, 1.8, 'power2.out');
    this.toShot('wide', 1.3, 'expo.out');
    this.impact.to('uVignette', 0.35, 1);
    this.cage.release(!this.isStill);
    if (this.isStill) return;

    this.debris.blast(center, 9 + stage * 2);
    this.blast.beam(color, 0.7 + stage * 0.2, 0.35 + stage * 0.2);
    this.blast.ring(WHITE, 13, 0.7);
    this.blast.ring(color, 17, 1.2);
    this.blast.streaks(center, color, 11 + stage * 3, 0.9);
    this.sparks.emit(center, color, 260, 6 + stage);
    this.sparks.emit(center, WHITE, 120, 4);
    this.embers.emit(center, color, 110 + stage * 50, 7 + stage);
    this.revealFx.flash(center, WHITE, 7, 0.35);
    this.revealFx.flash(center, color, 11, 0.8);
    this.rift.flare(1.6 + stage * 0.4, 1.8);
    this.altar.flare(2.4);
    this.pulseBloom(1.7 + stage * 0.25, 1);
    this.impact.wave(this.toUv(center), 0.05 + stage * 0.012, 1);
    void later(110).then(() => this.impact.wave(this.toUv(center), 0.03, 1.1));
    this.impact.to('uBlur', 0, 0.7, { from: 0.3 });
    this.impact.to('uSplit', 0, 0.9, { from: 0.04 });
    this.shake = 0.22 + stage * 0.07;
    gsap.fromTo(
      this.live,
      { fovKick: 13 },
      { fovKick: 0, duration: 1.1, ease: 'expo.out' }
    );
    for (let i = 0; i < 3 + stage; i++) {
      this.lightning.strike(
        center,
        new THREE.Vector3(spread(8), 1 + Math.random() * 8, spread(2) - 2),
        color,
        { width: 0.1, life: 0.3 + Math.random() * 0.25 }
      );
    }
  }

  // --- the cards ----------------------------------------------------------------------

  /** a card lands in front of the altar */
  thud(point: ScreenPoint) {
    if (this.isStill) return;
    this.sparks.emit(this.toPlane(point, FRONT_PLANE), WHITE, 10, 1.6);
    this.shake = Math.max(this.shake, 0.025);
  }

  /** the storm reaches for a card about to flip */
  anticipate(point: ScreenPoint, rarity: Rarity) {
    this.altarRarity = rarity;
    if (this.isStill) return;
    const color = lightOf(rarity);
    const at = this.toPlane(point, FRONT_PLANE);
    this.colorTarget.copy(color);
    this.altar.flare(0.6);
    this.rift.flare(0.6);
    this.sparks.emit(at, color, 30, 0.8);
  }

  /** a card flips: the rarer, the harder it hits */
  reveal(point: ScreenPoint, reveal: CardReveal) {
    this.altarRarity = reveal.rarity;
    if (this.isStill) return;
    const rarity = revealRarity(reveal.rarity);
    const color = lightOf(reveal.rarity);
    const at = this.toPlane(point, FRONT_PLANE);
    const uv = this.toUv(at);

    this.sparks.emit(at, WHITE, 16, 1.6);
    if (rarity === 'common') {
      this.sparks.emit(at, WHITE, 24, 2.8);
      this.kick(-0.07, 0.4);
    }
    if (rarity === 'rare') {
      this.boltTo(at, color, 1, 0.09);
      this.revealFx.flash(at, color, 5, 0.5);
      this.revealFx.flash(at, WHITE, 2.5, 0.25);
      this.sparks.emit(at, color, 90, 4);
      this.pulseBloom(1.3, 0.6);
      this.impact.wave(uv, 0.014, 0.7);
      this.shake = 0.05;
      this.kick(-0.14, 0.5);
    }
    if (rarity === 'epic') {
      this.boltTo(at, color, 3, 0.15);
      this.revealFx.flash(at, color, 8, 0.8);
      this.revealFx.flash(at, WHITE, 4, 0.3);
      this.revealFx.lightPillar(at, color);
      this.blast.streaks(at, color, 8, 0.7);
      this.sparks.emit(at, color, 170, 5.5);
      this.embers.emit(at, color, 40, 4.5);
      this.pulseBloom(1.9, 1);
      this.altar.flare(1.4);
      this.rift.flare(1.4);
      this.impact.wave(uv, 0.032, 0.9);
      this.impact.to('uSplit', 0, 0.6, { from: 0.022 });
      this.impact.to('uBlur', 0, 0.45, { from: 0.09 });
      this.shake = 0.15;
      this.kick(-0.75, 1);
    }
    if (rarity === 'legendary') {
      // the minion went back into its card
      this.boltTo(at, color, 4, 0.18);
      this.revealFx.flash(at, WHITE, 5, 0.4);
      this.revealFx.flash(at, color, 10, 1.2);
      this.revealFx.godRays(at, color);
      this.revealFx.emitEmbers(at, color, 7);
      this.blast.streaks(at, color, 11, 0.9);
      this.sparks.emit(at, color, 280, 7);
      this.embers.emit(at, new THREE.Color('#ffdd88'), 90, 5);
      this.pulseBloom(2, 1.6);
      this.altar.flare(3);
      this.rift.flare(2.2, 2);
      this.impact.wave(uv, 0.05, 1.1);
      this.impact.to('uSplit', 0, 0.8, { from: 0.035 });
      this.impact.to('uBlur', 0, 0.5, { from: 0.16 });
      this.shake = 0.3;
      this.kick(-0.5, 1);
    }
    if (reveal.isFoil) {
      RAINBOW.forEach(hue => this.sparks.emit(at, hue, 20, 3.6));
      this.revealFx.flash(at, RAINBOW[4], 4.5, 0.6);
      this.impact.to('uPrism', 0, 1.6, { from: 0.55, ease: 'power1.in' });
    }
    if (reveal.upgradedFrom) {
      this.embers.emit(at, lightOf(reveal.upgradedFrom), 50, 5);
      this.altar.flare(2);
    }
  }

  private boltTo(
    at: THREE.Vector3,
    color: THREE.Color,
    count: number,
    width: number
  ) {
    for (let i = 0; i < count; i++) {
      this.lightning.strike(
        new THREE.Vector3(at.x + spread(3.5), 8.5, at.z - 1),
        at,
        color,
        { width, life: 0.3 + Math.random() * 0.2 }
      );
    }
  }

  /** the cards were swallowed by the altar */
  swallow() {
    if (this.isStill) return;
    this.altar.flare(1.4);
    this.sparks.emit(
      new THREE.Vector3(0, ALTAR_TOP_Y + 0.1, 0),
      this.color,
      70,
      3.5
    );
  }

  /** back to the quiet of the hall */
  rest() {
    this.revealFx.stopEmbers();
    this.altarRarity = null;
    this.stage = 0;
    this.colorTarget.copy(NEUTRAL);
    this.energyTarget = 0;
    this.rift.open(0.2, 1.4, 'power2.out');
    gsap.killTweensOf(this.live);
    gsap.to(this.live, { timeScale: 1, dim: 0, duration: 0.4 });
    this.toShot('wide', 1.2);
  }

  // --- a legendary --------------------------------------------------------------------

  /** the hall goes dark around a card, and the storm turns gold */
  focus(point: ScreenPoint, rarity: Rarity) {
    this.altarRarity = rarity;
    const color = lightOf(rarity);
    this.colorTarget.copy(color);
    this.toShot('charge', 1.4);
    if (this.isStill) return;
    gsap.killTweensOf(this.live);
    gsap.to(this.live, { timeScale: 0.35, dim: 0.85, duration: 0.7 });
    this.impact.to('uVignette', 0.95, 0.8);
    this.rift.open(0.62, 1.4, 'power2.out');
    this.sparks.emit(this.toPlane(point, FRONT_PLANE), color, 40, 1);
  }

  /** a heartbeat from inside the card */
  beat(point: ScreenPoint, power: number) {
    if (this.isStill) return;
    const at = this.toPlane(point, FRONT_PLANE);
    this.impact.wave(this.toUv(at), 0.008 + power * 0.014, 0.8);
    this.impact.to('uSplit', 0, 0.4, { from: 0.005 + power * 0.01 });
    this.pulseBloom(1 + power * 0.7, 0.5);
    this.revealFx.flash(at, this.color, 4 + power * 3, 0.5);
    this.shake = 0.03 + power * 0.06;
    this.kick(-0.15 - power * 0.25, 0.5);
    this.boltTo(at, this.color, 1 + Math.round(power * 2), 0.06 + power * 0.05);
  }

  /** loads what will be summoned ahead of time */
  preload(spriteKey: string) {
    this.summoned.preload(spriteKey);
  }

  /**
   * What the card holds stands on the altar: first its shadow over a flash, then itself.
   * Resolves once it can be seen.
   */
  async summon(spriteKey: string, isFloating: boolean, isFoil: boolean) {
    const height = await this.summoned.load(spriteKey);
    const at = new THREE.Vector3(
      0,
      ALTAR_TOP_Y + (isFloating ? 0.75 : 0.02),
      0.35
    );
    const middle = at.clone().setY(at.y + (height ?? 2) / 2);
    this.impact.to('uVignette', 0.45, 0.4);
    this.impact.to('uBlack', 0, 0);
    this.toShot('hero', 0);
    gsap.killTweensOf(this.live);
    Object.assign(this.live, { timeScale: 1, dim: 0.35 });
    if (height !== null) this.summoned.show(at, isFloating);
    if (this.isStill) {
      this.summoned.setWhite(0, 0);
      return;
    }
    this.placeCamera();
    const uv = this.toUv(middle);
    this.impact.uniforms.uFocus.value.set(uv.x, uv.y);
    this.impact.uniforms.uTint.value.copy(this.color).lerp(WHITE, 0.2);
    // its shadow, on two frames that jump closer
    this.impact.to('uNegative', 1, 0);
    this.impact.to('uLines', 1, 0);
    this.live.nudge = -1.6;
    this.shake = 0.12;
    await later(130);
    this.live.nudge = -0.6;
    this.shake = 0.2;
    await later(130);
    this.live.nudge = 0;
    // the sprite is seen for what it is: only stronger lights glow
    gsap.to(this.bloom, { threshold: 1.02, duration: 0.5 });
    this.impact.to('uNegative', 0, 0);
    this.impact.to('uLines', 0, 0.5, { from: 0.55 });

    this.summoned.setWhite(0, 0.35);
    if (!isFloating) this.summoned.land();
    this.rift.open(1.05, 0.7);
    this.rift.flare(2.6, 2.6);
    this.altar.flare(3.5);
    this.debris.jolt(4);
    this.energyTarget = 0.6;
    this.live.energyFade = 1;
    this.blast.beam(this.color, 1.5, 0.5);
    this.blast.ring(this.color, 16, 1.1);
    this.blast.streaks(middle, this.color, 14, 1);
    this.revealFx.godRays(middle, this.color);
    this.revealFx.emitEmbers(middle, this.color, 5);
    this.sparks.emit(middle, this.color, 260, 7);
    this.sparks.emit(middle, WHITE, 90, 4.5);
    this.embers.emit(at, new THREE.Color('#ffdd88'), 140, 6);
    this.pulseBloom(1.7, 1.2);
    this.impact.wave(uv, 0.055, 1);
    this.impact.to('uSplit', 0, 0.9, { from: 0.04 });
    this.impact.to('uBlur', 0, 0.6, { from: 0.2 });
    if (isFoil) this.impact.to('uPrism', 0.34, 0.5, { from: 0.9 });
    this.shake = 0.35;
    for (let i = 0; i < 5; i++) {
      this.lightning.strike(
        new THREE.Vector3(spread(9), 9, -4),
        new THREE.Vector3(spread(5), 0, -1.5),
        this.color,
        { width: 0.16, life: 0.35 + Math.random() * 0.3 }
      );
    }
  }

  /** it strikes the air in front of it. `onHit` runs when the blow lands */
  async flourish(onHit: () => void) {
    await this.summoned.play('attack', () => {
      onHit();
      if (this.isStill) return;
      const at = this.summoned.group.position.clone();
      at.y += 1.2;
      this.shake = 0.28;
      this.impact.wave(this.toUv(at), 0.04, 0.9);
      this.impact.to('uSplit', 0, 0.5, { from: 0.028 });
      this.impact.to('uBlur', 0, 0.35, { from: 0.1 });
      this.pulseBloom(1.5, 0.7);
      this.blast.streaks(at, this.color, 10, 0.7);
      this.blast.ring(this.color, 9, 0.7);
      this.debris.jolt(2.5);
      this.kick(-0.5, 0.8);
    });
  }

  /** it turns back into light, and into a card at this point of the screen */
  async dismiss(point: ScreenPoint) {
    this.toShot('wide', 0.5, 'power2.in');
    this.impact.to('uPrism', 0, 0.4);
    this.impact.to('uVignette', 0.35, 1);
    this.energyTarget = 0;
    gsap.to(this.live, { energyFade: 0, duration: 0.6 });
    gsap.to(this.live, { dim: 0, duration: 1.6 });
    gsap.to(this.bloom, { threshold: BLOOM_THRESHOLD, duration: 0.4 });
    // the camera is on its way back: aim where the point will be
    const target = this.toPlane(point, FRONT_PLANE);
    await this.summoned.leave(target, this.isStill ? 0.1 : 0.42);
    this.impact.uniforms.uFocus.value.set(0.5, 0.5);
    this.rift.open(0.34, 2, 'power2.out');
  }

  // --- every frame --------------------------------------------------------------------

  /** a push of the camera that springs back */
  private kick(nudge: number, duration: number) {
    gsap.killTweensOf(this.live, 'nudge');
    gsap.fromTo(
      this.live,
      { nudge },
      { nudge: 0, duration, ease: 'elastic.out(1, 0.5)' }
    );
  }

  private pulseBloom(strength: number, duration: number) {
    gsap.killTweensOf(this.bloom, 'strength');
    gsap.fromTo(
      this.bloom,
      { strength: Math.max(strength, this.bloom.strength) },
      { strength: BASE_BLOOM, duration, ease: 'power2.out' }
    );
  }

  private updatePack(delta: number) {
    const { group } = this.pack;
    const state = this.packState;
    const ease = 1 - Math.exp(-delta * 12);

    if (state.name === 'held') {
      const previous = group.position.clone();
      group.position.lerp(state.target, 1 - Math.exp(-delta * 18));
      state.velocity
        .copy(group.position)
        .sub(previous)
        .divideScalar(Math.max(delta, 1e-3));
      const tilt = (value: number) =>
        THREE.MathUtils.clamp(value * DRAG_TILT, -MAX_DRAG_TILT, MAX_DRAG_TILT);
      const { x, y } = state.velocity;
      group.rotation.x += (tilt(-y) - group.rotation.x) * ease;
      group.rotation.y += (tilt(x) - group.rotation.y) * ease;
      group.rotation.z += (tilt(-x * 0.6) - group.rotation.z) * ease;
    }

    this.energy +=
      (this.energyTarget - this.energy) * (1 - Math.exp(-delta * 3));
    const isCharging = state.name === 'charging' || state.name === 'ready';
    if (isCharging && !this.isStill) {
      const { time, energy } = this;
      const tremble = energy ** 2 * 0.05;
      group.position.set(
        PACK_POINT.x + spread(tremble / 2),
        PACK_POINT.y + Math.sin(time * 2.4) * 0.06 + spread(tremble / 2),
        PACK_POINT.z
      );
      group.rotation.y = Math.sin(time * 1.1) * 0.22 * (1 - energy * 0.7);
      group.rotation.z = spread(tremble);

      // the storm leaks out of it
      this.nextArc -= delta;
      if (this.stage && this.nextArc <= 0) {
        this.arc(this.color);
        this.nextArc = (0.1 + Math.random() * 0.45) / this.stage;
      }
    }

    this.color.lerp(this.colorTarget, 1 - Math.exp(-delta * 5));
    const shown = this.isStill ? this.energy * 0.6 : this.energy;
    this.pack.setEnergy(shown * 0.85, this.color, { hasCracks: !this.isStill });
    const isResonating = state.name === 'held' && this.isAltarHovered;
    this.packGlow.material.color.copy(this.color);
    this.packGlow.material.opacity = Math.max(
      isCharging ? shown * 0.7 : 0,
      isResonating ? 0.35 + Math.sin(this.time * 6) * 0.1 : 0
    );
    this.packGlow.scale.setScalar(2.5 + shown * 2.6);
    this.energyField.update(
      delta,
      this.isStill || !isCharging ? 0 : this.energy,
      this.color,
      group.position
    );
  }

  private updateAltar(delta: number) {
    const isCharging =
      this.packState.name === 'charging' || this.packState.name === 'ready';
    if (isCharging) this.altar.setGlow(this.color, 0.5 + this.energy);
    else if (this.isAltarHovered) this.altar.setGlow(NEUTRAL, 1);
    else if (this.altarRarity) {
      this.altar.setGlow(lightOf(this.altarRarity), 0.6);
    } else this.altar.setGlow(NEUTRAL, 0.3);
    this.altar.update(this.time, delta, this.isStill);
  }

  private tick() {
    const realDelta = Math.min(this.clock.getDelta(), 0.1);
    const delta = realDelta * this.live.timeScale;
    this.time += delta;

    this.updatePack(delta);
    this.updateAltar(delta);
    this.halo.update(realDelta, !this.isStill);
    this.halves.update();
    this.cage.update(delta, this.pack.group.position, this.color);
    this.rift.update(this.isStill ? 0 : delta, this.color);
    this.debris.update(
      delta,
      this.isStill ? 0 : this.energy * this.live.energyFade,
      this.color
    );
    this.atmosphere.setDim(this.live.dim);
    this.atmosphere.update(this.time, delta);
    this.sparks.update(delta);
    this.embers.update(delta);
    this.revealFx.update(this.time, delta);
    this.lightning.update(realDelta);
    this.blast.update(delta);
    this.slashFx.update(realDelta);
    this.summoned.update(realDelta);

    this.impact.uniforms.uTime.value += realDelta;
    this.sway.lerp(this.pointer, 1 - Math.exp(-realDelta * 3));
    this.placeCamera();
    this.shake *= Math.exp(-realDelta * 5);
    this.composer.render(delta);
  }

  dispose() {
    this.isDisposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    const { group } = this.pack;
    gsap.killTweensOf([
      this.shot,
      this.live,
      this.bloom,
      group.position,
      group.rotation,
      group.scale
    ]);
    const parts = [
      this.impact,
      this.rift,
      this.debris,
      this.halves,
      this.halo,
      this.cage,
      this.energyField,
      this.sparks,
      this.embers,
      this.lightning,
      this.blast,
      this.revealFx,
      this.slashFx,
      this.summoned,
      this.pack,
      this.atmosphere,
      this.glowTexture
    ];
    parts.forEach(part => part.dispose());
    this.packGlow.material.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
