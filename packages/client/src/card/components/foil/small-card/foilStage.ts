import { clamp } from '@game/shared';
import type { SpriteData } from '@/assets';
import { FoilRenderer, type FoilDrawing, type Rect } from './foilRenderer';

const CARD_WIDTH = 97;
const CARD_HEIGHT = 81;

export type FoilActorState = {
  sprite: SpriteData;
  spriteFrame: number;
  spriteRect: Rect;
  backRect: Rect;
  frontRect: Rect;
  stats: FoilDrawing['stats'];
  /** a dormant foil stops shining, until it wakes up with a surge */
  isDormant: boolean;
};

export type FoilActorOptions = {
  /** the element the card is laid out in: it must not tilt itself */
  root: HTMLElement;
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
  getState: () => FoilActorState;
  /** x and y: where the pointer pushes the card, -1..1. lift: 0 at rest, 1 when the card is hovered */
  onTilt: (x: number, y: number, lift: number) => void;
};

// how far from a card the cursor still lights it, in pixels
const LIGHT_REACH = 460;
// without moving for this long, the cursor lets go of the cards around it
const POINTER_IDLE_DELAY = 2500;
const MAX_PIXEL_RATIO = 4;
// minimum time between two frames, in ms: 60fps when something reacts to the player, 30fps otherwise
const ACTIVE_INTERVAL = 14;
const CALM_INTERVAL = 30;
const LAYOUT_INTERVAL = 250;
const DORMANT_ENERGY = 0.1;

const approach = (from: number, to: number, speed: number, delta: number) =>
  from + (to - from) * (1 - Math.exp(-speed * delta));

const pointer = { x: -9999, y: -9999, movedAt: -Infinity };

/** A foil card on the stage: where its light is, how much it shines, how it leans. */
export class FoilActor {
  isVisible = true;
  private seed = Math.random();
  private energy = 0;
  private hover = 0;
  private isHovered = false;
  private isAsleep = false;
  private pulseStart = -Infinity;
  private light = { x: -0.4, y: -0.6, strength: 0.55 };
  private tilt = { x: 0, y: 0, lift: 0 };
  private pixelScale = 1;
  private center = { x: 0, y: 0 };
  private halfSize = { x: 1, y: 1 };
  private measuredAt = -Infinity;

  constructor(readonly options: FoilActorOptions) {
    options.root.addEventListener('pointerenter', this.onEnter);
    options.root.addEventListener('pointerleave', this.onLeave);
  }

  destroy() {
    this.options.root.removeEventListener('pointerenter', this.onEnter);
    this.options.root.removeEventListener('pointerleave', this.onLeave);
  }

  private onEnter = () => {
    this.isHovered = true;
    this.measuredAt = -Infinity;
  };

  private onLeave = () => {
    this.isHovered = false;
  };

  /** A ring of light runs through the card. */
  surge() {
    this.pulseStart = performance.now();
  }

  get isActive() {
    return (
      this.isHovered ||
      this.hover > 0.01 ||
      performance.now() - this.pulseStart < 1500
    );
  }

  measure(now: number) {
    if (now - this.measuredAt < LAYOUT_INTERVAL) return;
    this.measuredAt = now;
    const { root } = this.options;
    const box = root.getBoundingClientRect();
    this.center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    this.halfSize = { x: box.width / 2 || 1, y: box.height / 2 || 1 };
    this.pixelScale = root.offsetWidth / CARD_WIDTH;
  }

  update(now: number, delta: number, isReducedMotion: boolean): FoilDrawing {
    const state = this.options.getState();

    if (this.isAsleep && !state.isDormant) this.surge();
    this.isAsleep = state.isDormant;
    // the very first light comes with a surge
    if (this.energy === 0) this.surge();
    this.energy = approach(
      this.energy,
      state.isDormant ? DORMANT_ENERGY : 1,
      state.isDormant ? 3 : 4.5,
      delta
    );
    this.hover = approach(
      this.hover,
      this.isHovered && !state.isDormant ? 1 : 0,
      9,
      delta
    );

    const offset = {
      x: (pointer.x - this.center.x) / this.halfSize.x,
      y: (pointer.y - this.center.y) / this.halfSize.y
    };
    this.updateLight(now, delta, offset, isReducedMotion);
    this.updateTilt(delta, offset, isReducedMotion || state.isDormant);

    return {
      back: { canvas: this.options.back, rect: state.backRect },
      front: { canvas: this.options.front, rect: state.frontRect },
      scale: clamp(
        this.pixelScale * window.devicePixelRatio,
        0.5,
        MAX_PIXEL_RATIO
      ),
      sprite: state.sprite,
      spriteFrame: state.spriteFrame,
      spriteRect: state.spriteRect,
      stats: state.stats,
      // the foil is frozen, only its light moves, with the cursor
      time: isReducedMotion ? 20 : now / 1000,
      seed: this.seed,
      energy: this.energy,
      hover: this.hover,
      pulse: isReducedMotion ? 99 : (now - this.pulseStart) / 1000,
      light: this.light
    };
  }

  // The cursor is a lamp over the whole table: every foil around it leans its light towards it.
  // Away from it, the light turns slowly, like a wave from one side of the screen to the other.
  private updateLight(
    now: number,
    delta: number,
    offset: { x: number; y: number },
    isReducedMotion: boolean
  ) {
    const distance = Math.hypot(
      pointer.x - this.center.x,
      pointer.y - this.center.y
    );
    const isPointerAwake = now - pointer.movedAt < POINTER_IDLE_DELAY;
    const pull = this.isHovered
      ? 1
      : isPointerAwake
        ? clamp(1 - distance / LIGHT_REACH, 0, 1) ** 0.7
        : 0;

    const phase = isReducedMotion
      ? 0
      : now / 2600 - (this.center.x / window.innerWidth) * Math.PI * 1.5;
    const idle = {
      x: Math.cos(phase) * 0.75,
      y: Math.sin(phase) * 0.45 - 0.35
    };

    const length = Math.hypot(offset.x, offset.y);
    const shortened = length > 1 ? 1 / length : 1;
    const target = {
      x: idle.x + (offset.x * shortened - idle.x) * pull,
      y: idle.y + (offset.y * shortened - idle.y) * pull,
      strength: 0.55 + 0.45 * pull
    };
    this.light.x = approach(this.light.x, target.x, 10, delta);
    this.light.y = approach(this.light.y, target.y, 10, delta);
    this.light.strength = approach(
      this.light.strength,
      target.strength,
      8,
      delta
    );
  }

  private updateTilt(
    delta: number,
    offset: { x: number; y: number },
    isDisabled: boolean
  ) {
    const isLeaning = this.isHovered && !isDisabled;
    const { tilt } = this;
    if (!isLeaning && tilt.lift === 0) return;

    const target = isLeaning
      ? { x: clamp(offset.x, -1, 1), y: clamp(offset.y, -1, 1), lift: 1 }
      : { x: 0, y: 0, lift: 0 };
    tilt.x = approach(tilt.x, target.x, 11, delta);
    tilt.y = approach(tilt.y, target.y, 11, delta);
    tilt.lift = approach(tilt.lift, target.lift, 11, delta);
    if (!isLeaning && Math.hypot(tilt.x, tilt.y, tilt.lift) < 0.01) {
      this.tilt = { x: 0, y: 0, lift: 0 };
    }
    this.options.onTilt(this.tilt.x, this.tilt.y, this.tilt.lift);
  }
}

/** Runs all the foil cards of the page in a single loop, which stops when there is none. */
class FoilStage {
  private actors = new Set<FoilActor>();
  private animationFrame = 0;
  private lastDraw = 0;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        for (const actor of this.actors) {
          if (actor.options.root === entry.target) {
            actor.isVisible = entry.isIntersecting;
          }
        }
      }
    },
    { rootMargin: '60px' }
  );

  constructor(private renderer: FoilRenderer) {
    window.addEventListener(
      'pointermove',
      e => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.movedAt = performance.now();
      },
      { passive: true, capture: true }
    );
  }

  get sprites() {
    return this.renderer.sprites;
  }

  add(actor: FoilActor) {
    this.actors.add(actor);
    this.observer.observe(actor.options.root);
    if (!this.animationFrame) {
      this.lastDraw = performance.now();
      this.animationFrame = requestAnimationFrame(this.tick);
    }
  }

  remove(actor: FoilActor) {
    this.actors.delete(actor);
    this.observer.unobserve(actor.options.root);
    actor.destroy();
    if (this.actors.size === 0) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = 0;
    }
  }

  private tick = () => {
    this.animationFrame = requestAnimationFrame(this.tick);
    const now = performance.now();
    const elapsed = now - this.lastDraw;
    const visible = [...this.actors].filter(actor => actor.isVisible);
    const isActive =
      now - pointer.movedAt < 300 || visible.some(actor => actor.isActive);
    if (elapsed < (isActive ? ACTIVE_INTERVAL : CALM_INTERVAL)) return;
    this.lastDraw = now;

    // all the reads, then all the writes
    const ready = visible.filter(actor => {
      const { sprite, spriteFrame } = actor.options.getState();
      return this.renderer.canDraw(sprite, spriteFrame);
    });
    ready.forEach(actor => actor.measure(now));
    // a page coming back from the background does not jump
    const delta = Math.min(elapsed / 1000, 0.1);
    this.renderer.draw(
      ready.map(actor => actor.update(now, delta, this.reducedMotion.matches))
    );
  };
}

let stage: FoilStage | null | undefined;

/** null when the browser cannot draw the foils */
export const getFoilStage = () => {
  if (stage === undefined) {
    const renderer = FoilRenderer.create();
    stage = renderer ? new FoilStage(renderer) : null;
  }
  return stage;
};

export const CARD_RECT: Rect = { x: 0, y: 0, w: CARD_WIDTH, h: CARD_HEIGHT };
