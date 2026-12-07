import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { gsap } from 'gsap';
import type { Rarity } from '@game/engine/src/card/card.enums';
import { assets } from '@/assets';
import type { UnopenedBoosterPack } from '../packOpener.types';
import { revealRarity, type CardReveal } from '../revealLadder';
import { rarityColor } from '../rarityColor';
import { ALTAR_RADIUS, ALTAR_TOP_Y, createAltar } from './altar';
import { createAtmosphere } from './atmosphere';
import { createPackMesh } from './packMesh';
import { createEnergyField, createSparkBurst } from './particles';
import { createRevealFx } from './revealFx';
import { createGlowTexture } from './textures';

export type ScreenPoint = { x: number; y: number };

const NEUTRAL_COLOR = new THREE.Color('#c9d2ff');
/** Where the pack levitates while it charges, above the altar. */
const LEVITATION_POINT = new THREE.Vector3(0, ALTAR_TOP_Y + 1.25, 0.25);
/** The plane the held pack moves on: in front of the altar, closer to the camera. */
const DRAG_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.5);
const CAMERA_TARGET = new THREE.Vector3(0, 2.1, 0);
/** Tilt in radians per (world unit / second) of drag speed. */
const DRAG_TILT = 0.06;
const MAX_DRAG_TILT = 0.7;
/** Before the server answers, the build-up creeps towards this much energy. */
const ENERGY_BEFORE_RESPONSE = 0.45;
const BASE_BLOOM = 0.8;
/** The hues of a foil's rainbow refraction burst. */
const RAINBOW = [0, 45, 110, 180, 220, 285].map(hue =>
  new THREE.Color().setHSL(hue / 360, 1, 0.65)
);

const packImageUrl = (pack: UnopenedBoosterPack) =>
  assets[`ui/packs/${pack.icon}`]?.path;

type PackState =
  | { name: 'hidden' }
  | { name: 'held'; target: THREE.Vector3; velocity: THREE.Vector3 }
  | { name: 'flying' }
  | {
      name: 'charging';
      startedAt: number;
      /** set once the best rarity is known */
      response: {
        at: number;
        remainingMs: number;
        energyAtResponse: number;
      } | null;
    }
  | { name: 'torn' };

/**
 * The full-screen three.js scene behind the cards: the altar, its atmosphere and the 3D pack.
 * It plays the opening sequence for the opener, and the drag for the pack stack.
 */
export class OpenerScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  private clock = new THREE.Clock();
  private glowTexture = createGlowTexture();
  private altar = createAltar(this.glowTexture);
  private atmosphere: ReturnType<typeof createAtmosphere>;
  private pack = createPackMesh();
  private packGlow: THREE.Sprite;
  private energyField = createEnergyField(this.glowTexture);
  private sparks = createSparkBurst(this.glowTexture);
  private flash: THREE.Sprite;
  private resizeObserver: ResizeObserver;

  private packState: PackState = { name: 'hidden' };
  private energy = 0;
  private chargeColor = NEUTRAL_COLOR.clone();
  private chargeTargetColor = NEUTRAL_COLOR.clone();
  private isAltarHovered = false;
  private altarRarity: Rarity | null = null;
  private stackAnchor: ScreenPoint = { x: 0, y: 0 };
  private cameraNudge = new THREE.Vector3();
  private revealFx = createRevealFx(this.scene, this.glowTexture);
  /** Slows the scene down during a legendary reveal: 1 is normal speed. */
  private timeScale = 1;
  private sceneTime = 0;
  /** How dark the environment is: 0 fully lit, 1 dark. */
  private dim = 0;
  /** The screen shake's amplitude, in world units: decays on its own. */
  private shake = 0;

  constructor(
    private container: HTMLElement,
    private options: { reducedMotion: () => boolean }
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.atmosphere = createAtmosphere(this.scene, this.glowTexture, options);
    this.scene.add(this.altar.group);

    this.pack.group.visible = false;
    this.scene.add(this.pack.group);
    this.packGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0
      })
    );
    this.packGlow.scale.setScalar(3);
    this.pack.group.add(this.packGlow);
    this.packGlow.position.z = -0.2;

    this.flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0
      })
    );
    this.scene.add(this.energyField.points, this.sparks.points, this.flash);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      BASE_BLOOM,
      0.55,
      0.7
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private get reducedMotion() {
    return this.options.reducedMotion();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.atmosphere.resize(this.camera.aspect);
    // back away on narrow screens so the altar still fits
    const distance = 9.5 * Math.max(1, 1.4 / this.camera.aspect);
    this.camera.position.set(0, 3.3, distance);
    this.camera.lookAt(CAMERA_TARGET);
    this.camera.updateProjectionMatrix();
  }

  private toScreen(point: THREE.Vector3): ScreenPoint {
    const rect = this.container.getBoundingClientRect();
    const ndc = point.clone().project(this.camera);
    return {
      x: rect.left + ((ndc.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - ndc.y) / 2) * rect.height
    };
  }

  private toDragPlane(point: ScreenPoint) {
    return this.toPlane(point, DRAG_PLANE);
  }

  private toPlane({ x, y }: ScreenPoint, plane: THREE.Plane) {
    const rect = this.container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((x - rect.left) / rect.width) * 2 - 1,
      -((y - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const point = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, point);
    return point;
  }

  /** Where the pack levitates on screen: the cards burst from there. */
  get packOrigin() {
    return this.toScreen(LEVITATION_POINT);
  }

  /** The middle of the altar's top on screen: the cards are sucked in there. */
  get altarCenter() {
    return this.toScreen(new THREE.Vector3(0, ALTAR_TOP_Y, 0));
  }

  /** Whether a held pack at this screen point would land on the altar. */
  isOverAltar(point: ScreenPoint) {
    const center = this.toScreen(new THREE.Vector3(0, ALTAR_TOP_Y, 0));
    const edge = this.toScreen(new THREE.Vector3(ALTAR_RADIUS, ALTAR_TOP_Y, 0));
    const top = this.toScreen(
      LEVITATION_POINT.clone().add(new THREE.Vector3(0, 1.2, 0))
    );
    const bottom = this.toScreen(new THREE.Vector3(0, 0, ALTAR_RADIUS));
    const halfWidth = Math.abs(edge.x - center.x) * 1.25;
    return (
      Math.abs(point.x - center.x) <= halfWidth &&
      point.y >= top.y &&
      point.y <= bottom.y
    );
  }

  /** Where packs fly back to: the middle of the stack on screen. */
  setStackAnchor(point: ScreenPoint) {
    this.stackAnchor = point;
  }

  setAltarHover(isHovered: boolean) {
    const isEntering = isHovered && !this.isAltarHovered;
    this.isAltarHovered = isHovered;
    this.altar.setHover(isHovered);
    if (isEntering && !this.reducedMotion) {
      // the altar answers the pack as it comes over it
      this.altar.flare(0.7);
      this.sparks.emit(
        new THREE.Vector3(0, ALTAR_TOP_Y + 0.1, 0),
        NEUTRAL_COLOR,
        45,
        3
      );
    }
  }

  /** Tints the altar with the rarity of what is on show, or lets it rest. */
  setAltarRarity(rarity: Rarity | null) {
    this.altarRarity = rarity;
  }

  /** A flare of the altar, e.g. when it swallows the cards. */
  flareAltar() {
    if (!this.reducedMotion) this.altar.flare(1.2);
  }

  preloadPack(pack: UnopenedBoosterPack) {
    const url = packImageUrl(pack);
    if (url) void this.pack.preload(url);
  }

  private showPack(pack: UnopenedBoosterPack, position: THREE.Vector3) {
    gsap.killTweensOf([
      this.pack.group.position,
      this.pack.group.rotation,
      this.pack.group.scale,
      this.pack.body.position,
      this.pack.strip.position,
      this.pack.strip.rotation
    ]);
    this.pack.reset();
    this.energy = 0;
    this.pack.group.position.copy(position);
    this.pack.group.visible = true;
    const url = packImageUrl(pack);
    if (url) void this.pack.setImage(url);
  }

  /** Turns a pack of the stack into the 3D pack, under the pointer. */
  pickUp(pack: UnopenedBoosterPack, point: ScreenPoint) {
    const position = this.toDragPlane(point);
    this.showPack(pack, position);
    this.pack.group.scale.setScalar(0.6);
    gsap.to(this.pack.group.scale, {
      x: 1,
      y: 1,
      z: 1,
      duration: 0.25,
      ease: 'back.out(2)'
    });
    this.packState = {
      name: 'held',
      target: position.clone(),
      velocity: new THREE.Vector3()
    };
  }

  dragTo(point: ScreenPoint) {
    if (this.packState.name !== 'held') return;
    this.packState.target.copy(this.toDragPlane(point));
  }

  private async flyToStack() {
    this.packState = { name: 'flying' };
    const target = this.toDragPlane(this.stackAnchor);
    const duration = this.reducedMotion ? 0.25 : 0.55;
    const group = this.pack.group;
    gsap.to(group.rotation, {
      x: 0,
      y: this.reducedMotion ? 0 : Math.PI * 2,
      z: 0,
      duration
    });
    gsap.to(group.scale, { x: 0.45, y: 0.45, z: 0.45, duration });
    await gsap.to(group.position, {
      x: target.x,
      y: target.y,
      z: target.z,
      duration,
      ease: 'power2.in'
    });
    group.visible = false;
    this.packState = { name: 'hidden' };
  }

  /** Sends the held pack back to the stack, e.g. after a drop outside the altar. */
  returnToStack() {
    return this.flyToStack();
  }

  startCharge(pack: UnopenedBoosterPack) {
    // a pack replayed without a drag (e.g. in the playground) appears on the altar
    if (this.packState.name !== 'held') {
      this.showPack(pack, LEVITATION_POINT.clone().setY(ALTAR_TOP_Y + 0.6));
    }
    this.packState = {
      name: 'charging',
      startedAt: performance.now(),
      response: null
    };
    this.chargeTargetColor.copy(NEUTRAL_COLOR);
    this.chargeColor.copy(NEUTRAL_COLOR);

    const group = this.pack.group;
    gsap.to(group.rotation, { x: 0, y: 0, z: 0, duration: 0.35 });
    gsap.to(group.scale, { x: 1, y: 1, z: 1, duration: 0.35 });
    gsap.to(group.position, {
      x: LEVITATION_POINT.x,
      y: LEVITATION_POINT.y,
      z: LEVITATION_POINT.z,
      duration: this.reducedMotion ? 0.3 : 0.45,
      ease: 'back.out(1.6)'
    });
    if (!this.reducedMotion) this.altar.flare(0.6);
  }

  setChargeRarity(rarity: Rarity, remainingMs: number) {
    if (this.packState.name !== 'charging') return;
    this.chargeTargetColor.set(rarityColor(rarity));
    this.packState.response = {
      at: performance.now(),
      remainingMs,
      energyAtResponse: this.energy
    };
  }

  tear() {
    const color = this.chargeColor.clone();
    this.packState = { name: 'torn' };
    this.energy = 0;
    const position = this.pack.group.position.clone();
    const { body, strip } = this.pack;

    if (this.reducedMotion) {
      this.fadePackOut(0.4);
      return;
    }

    // the strip flies off, the body drops away and fades as the cards burst out
    gsap.to(strip.position, {
      x: 0.9,
      y: '+=1.6',
      z: 0.6,
      duration: 0.7,
      ease: 'power2.out'
    });
    gsap.to(strip.rotation, {
      x: 1.2,
      z: -2.4,
      duration: 0.7,
      ease: 'power2.out'
    });
    gsap.to(body.position, { y: -0.4, duration: 0.5, ease: 'power2.in' });
    this.fadePackOut(0.5);

    this.sparks.emit(position, color, 160, 5);
    this.sparks.emit(position, new THREE.Color('white'), 60, 3);
    this.flash.position.copy(position);
    this.flash.material.color.copy(color);
    gsap.fromTo(
      this.flash.scale,
      { x: 0.5, y: 0.5 },
      { x: 10, y: 10, duration: 0.6, ease: 'power2.out' }
    );
    gsap.fromTo(
      this.flash.material,
      { opacity: 1 },
      { opacity: 0, duration: 0.6 }
    );
    gsap.fromTo(
      this.bloom,
      { strength: 2.2 },
      { strength: BASE_BLOOM, duration: 0.8 }
    );
    gsap.fromTo(
      this.cameraNudge,
      { z: -0.35 },
      { z: 0, duration: 0.6, ease: 'elastic.out(1, 0.5)' }
    );
    this.altar.flare(1.5);
  }

  private fadePackOut(duration: number) {
    const fade = { opacity: 1 };
    gsap.to(fade, {
      opacity: 0,
      duration,
      onUpdate: () => this.pack.setOpacity(fade.opacity),
      onComplete: () => {
        this.pack.group.visible = false;
        this.packState = { name: 'hidden' };
      }
    });
  }

  async reseal() {
    this.chargeTargetColor.copy(NEUTRAL_COLOR);
    const fade = { energy: this.energy };
    this.packState = { name: 'flying' };
    await gsap.to(fade, {
      energy: 0,
      duration: this.reducedMotion ? 0.2 : 0.5,
      onUpdate: () => {
        this.energy = fade.energy;
      }
    });
    await this.flyToStack();
  }

  private chargeEnergy(
    state: Extract<PackState, { name: 'charging' }>,
    now: number
  ) {
    if (!state.response) {
      const elapsed = now - state.startedAt;
      return ENERGY_BEFORE_RESPONSE * (1 - Math.exp(-elapsed / 1500));
    }
    const { at, remainingMs, energyAtResponse } = state.response;
    const progress =
      remainingMs <= 0
        ? 1
        : THREE.MathUtils.clamp((now - at) / remainingMs, 0, 1);
    return energyAtResponse + (1 - energyAtResponse) * progress ** 1.6;
  }

  private updatePack(time: number, delta: number) {
    const group = this.pack.group;
    const state = this.packState;

    if (state.name === 'held') {
      const previous = group.position.clone();
      group.position.lerp(state.target, 1 - Math.exp(-delta * 18));
      state.velocity
        .copy(group.position)
        .sub(previous)
        .divideScalar(Math.max(delta, 1e-3));
      const clamp = (value: number) =>
        THREE.MathUtils.clamp(value, -MAX_DRAG_TILT, MAX_DRAG_TILT);
      const ease = 1 - Math.exp(-delta * 12);
      group.rotation.x +=
        (clamp(-state.velocity.y * DRAG_TILT) - group.rotation.x) * ease;
      group.rotation.y +=
        (clamp(state.velocity.x * DRAG_TILT) - group.rotation.y) * ease;
      group.rotation.z +=
        (clamp(-state.velocity.x * DRAG_TILT * 0.6) - group.rotation.z) * ease;
    }

    if (state.name === 'charging') {
      this.energy = this.chargeEnergy(state, performance.now());
      if (!this.reducedMotion && !gsap.isTweening(group.position)) {
        // levitate, sway, and tremble harder as the energy rises
        const tremble = this.energy ** 2 * 0.045;
        group.position.set(
          LEVITATION_POINT.x + (Math.random() - 0.5) * tremble,
          LEVITATION_POINT.y +
            Math.sin(time * 2.4) * 0.06 +
            (Math.random() - 0.5) * tremble,
          LEVITATION_POINT.z
        );
        group.rotation.y = Math.sin(time * 0.9) * 0.18 * (1 - this.energy);
        group.rotation.z = (Math.random() - 0.5) * tremble * 2;
      }
    }

    this.chargeColor.lerp(this.chargeTargetColor, 1 - Math.exp(-delta * 5));
    const visibleEnergy = this.reducedMotion ? this.energy * 0.6 : this.energy;
    this.pack.setEnergy(visibleEnergy, this.chargeColor, {
      hasCracks: !this.reducedMotion
    });
    // the held pack resonates with the altar it hovers
    const resonance =
      state.name === 'held' && this.isAltarHovered
        ? 0.35 + Math.sin(time * 6) * 0.1
        : 0;
    this.packGlow.material.color.copy(this.chargeColor);
    this.packGlow.material.opacity = Math.max(visibleEnergy * 0.9, resonance);
    this.packGlow.scale.setScalar(2.5 + visibleEnergy * 2.5);
    this.energyField.update(
      delta,
      this.reducedMotion || state.name !== 'charging' ? 0 : this.energy,
      this.chargeColor,
      group.position
    );
  }

  private updateAltarGlow() {
    if (this.packState.name === 'charging') {
      this.altar.setGlow(this.chargeColor, 0.5 + this.energy * 0.9);
    } else if (this.isAltarHovered) {
      this.altar.setGlow(NEUTRAL_COLOR, 1);
    } else if (this.altarRarity) {
      this.altar.setGlow(rarityColor(this.altarRarity), 0.55);
    } else {
      this.altar.setGlow(NEUTRAL_COLOR, 0.3);
    }
  }

  private tick() {
    const realDelta = Math.min(this.clock.getDelta(), 0.1);
    // time slows during a legendary reveal
    const delta = realDelta * this.timeScale;
    this.sceneTime += delta;
    const time = this.sceneTime;
    this.updatePack(time, delta);
    this.updateAltarGlow();
    this.altar.update(time, delta, this.reducedMotion);
    this.atmosphere.setDim(this.dim);
    this.atmosphere.update(time, delta);
    this.sparks.update(delta);
    this.revealFx.update(time, delta);

    const base = this.camera.position.clone();
    this.camera.position.add(this.cameraNudge);
    if (this.shake > 0.001 && !this.reducedMotion) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.shake *= Math.exp(-realDelta * 5);
    this.composer.render(delta);
    this.camera.position.copy(base);
  }

  // --- the reveal ladder ------------------------------------------------------------

  /**
   * The beat before an epic or legendary flip, at the card's screen point.
   * A legendary slows time and dims the environment until it flips.
   */
  anticipateReveal(point: ScreenPoint, reveal: CardReveal) {
    if (this.reducedMotion) return;
    const rarity = revealRarity(reveal.rarity);
    const color = new THREE.Color(rarityColor(reveal.rarity));
    const position = this.toPlane(point, DRAG_PLANE);
    this.setAltarRarity(reveal.rarity);
    if (rarity === 'epic') {
      this.altar.flare(0.5);
      this.sparks.emit(position, color, 30, 0.8);
    }
    if (rarity === 'legendary') {
      this.killTimeTweens();
      gsap.to(this, { timeScale: 0.2, dim: 0.8, duration: 0.7 });
      this.altar.flare(0.8);
    }
  }

  /** A card flips at this screen point: plays the scene's share of its step of the reveal ladder. */
  revealCard(point: ScreenPoint, reveal: CardReveal) {
    // the altar takes the color of the latest reveal
    this.setAltarRarity(reveal.rarity);
    // reduced motion: the colors and the stinger tell the rarity
    if (this.reducedMotion) return;
    const rarity = revealRarity(reveal.rarity);
    const color = new THREE.Color(rarityColor(reveal.rarity));
    const position = this.toPlane(point, DRAG_PLANE);
    const white = new THREE.Color('white');

    // every flip: a particle puff
    this.sparks.emit(position, white, 14, 1.4);

    if (rarity === 'common') {
      // a few more particles and a subtle camera nudge, no glow
      this.sparks.emit(position, white, 24, 2.6);
      this.nudgeCamera(-0.07, 0.45);
    }
    if (rarity === 'rare') {
      this.revealFx.flash(position, color, 5, 0.5);
      this.revealFx.flash(position, white, 2.5, 0.25);
      this.sparks.emit(position, color, 80, 3.6);
      this.pulseBloom(1.3, 0.6);
      this.nudgeCamera(-0.12, 0.5);
    }
    if (rarity === 'epic') {
      this.revealFx.flash(position, color, 7, 0.7);
      this.revealFx.flash(position, white, 3.5, 0.3);
      this.revealFx.lightPillar(position, color);
      this.sparks.emit(position, color, 140, 4.5);
      this.pulseBloom(2, 1);
      this.altar.flare(1.2);
      // a small punch-in: the camera dives towards the card, then eases back
      gsap.killTweensOf(this.cameraNudge);
      gsap
        .timeline()
        .to(this.cameraNudge, { z: -0.7, duration: 0.18, ease: 'power3.out' })
        .to(
          this.cameraNudge,
          { z: 0, duration: 0.9, ease: 'power2.inOut' },
          '+=0.25'
        );
    }
    if (rarity === 'legendary') {
      this.killTimeTweens();
      // time catches up, the room comes back to light after the blast
      gsap.to(this, { timeScale: 1, duration: 1.6, ease: 'power2.in' });
      gsap.to(this, {
        dim: 0,
        duration: 2.4,
        delay: 0.6,
        ease: 'power1.inOut'
      });
      this.revealFx.flash(position, white, 4, 0.35);
      this.revealFx.flash(position, color, 8, 1.2);
      this.revealFx.godRays(position, color);
      this.sparks.emit(position, color, 260, 6.5);
      this.sparks.emit(position, white, 90, 4);
      this.sparks.emit(position, new THREE.Color('#ffdd88'), 120, 2.5);
      this.revealFx.emitEmbers(position, color, 6);
      this.pulseBloom(2.1, 1.8);
      this.altar.flare(3);
      this.shake = 0.22;
      this.nudgeCamera(-0.4, 1);
    }

    if (reveal.isFoil) {
      // the rainbow refraction burst
      RAINBOW.forEach(hue => this.sparks.emit(position, hue, 18, 3.2));
      this.revealFx.flash(position, RAINBOW[4], 4.5, 0.6);
    }

    if (reveal.upgradedFrom) {
      // the old rarity bursts away as the new one takes its place
      this.sparks.emit(
        position,
        new THREE.Color(rarityColor(reveal.upgradedFrom)),
        60,
        5
      );
      this.revealFx.flash(position, color, 9, 0.9);
      this.altar.flare(2);
    }
  }

  /** Ends the effects that outlast a reveal, e.g. when the cards are sucked into the altar. */
  clearReveals() {
    this.revealFx.stopEmbers();
    this.killTimeTweens();
    gsap.to(this, { timeScale: 1, dim: 0, duration: 0.4 });
  }

  /** Stops the slowing of time and the dimming of a legendary reveal. */
  private killTimeTweens() {
    gsap.killTweensOf(this, 'timeScale,dim');
  }

  private nudgeCamera(z: number, duration: number) {
    gsap.killTweensOf(this.cameraNudge);
    gsap.fromTo(
      this.cameraNudge,
      { z },
      { z: 0, duration, ease: 'elastic.out(1, 0.5)' }
    );
  }

  private pulseBloom(strength: number, duration: number) {
    gsap.killTweensOf(this.bloom);
    gsap.fromTo(
      this.bloom,
      { strength: Math.max(strength, this.bloom.strength) },
      { strength: BASE_BLOOM, duration, ease: 'power2.out' }
    );
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    gsap.killTweensOf(this);
    this.revealFx.dispose();
    gsap.killTweensOf([
      this.bloom,
      this.cameraNudge,
      this.flash.scale,
      this.flash.material
    ]);
    this.pack.dispose();
    this.energyField.dispose();
    this.sparks.dispose();
    this.glowTexture.dispose();
    this.atmosphere.dispose();
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        materials.forEach(material => {
          (material as THREE.MeshStandardMaterial).map?.dispose();
          material.dispose();
        });
      }
    });
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
