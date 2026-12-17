/**
 * Sparks around the deck carousel. They live in the ring's space: x to the right, y down,
 * z towards the viewer, from the center of the ring, at the height of the decks' centers.
 * The carousel projects them on the screen with the same perspective as the decks.
 */

export type Projection = (
  x: number,
  y: number,
  z: number
) => { x: number; y: number; scale: number };

export type RingShape = {
  radius: number;
  // height of the floor, below the decks' centers
  floorY: number;
  // gap between the floor and the bottom of the decks floating above it
  lift: number;
  cardWidth: number;
  cardHeight: number;
  deckCount: number;
  // angle between two decks, and how far the ring has turned, in radians
  step: number;
  rotation: number;
  // how fast the decks turn, in radians per second
  angularVelocity: number;
  // 0 when the ring stands still, 1 when it turns fast
  energy: number;
  // scales the sparks that rise on their own: 0 before the circle lights up, 1 once it has
  ambient: number;
};

const SPRITES = { gold: 0, cyan: 1, white: 2 } as const;
// the rainbow sprites come after those
const RAINBOW_HUES = [0, 35, 60, 130, 200, 280];
const RAINBOW_START = 3;
type Sprite = number;

type Particle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  // height of the spark over its width: the fast ones are streaks
  stretch: number;
  sprite: Sprite;
  // upward acceleration, in pixels per second squared
  buoyancy: number;
  // phase of its flicker
  seed: number;
  // how much the ring's turning drags it along
  drag: number;
};

const MAX_PARTICLES = 1200;
// per second
const EMBER_RATE = 70;
const EMBER_RATE_WHEN_TURNING = 160;
const STREAK_RATE = 18;
const MOTE_RATE = 10;
// per deck
const SOCKET_RATE = 9;

const makeSprite = (color: string) => {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.25, color);
  gradient.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.3)'));
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return canvas;
};

// ribbons of rainbow light twisting around each other as they fly up from a deck's socket
type Beam = {
  // index of the deck it rises from
  deck: number;
  age: number;
  life: number;
  // relative size: the last deck to rise gets bigger ribbons
  size: number;
  seed: number;
};

const RIBBONS = 3;
// sparks drawn along each ribbon: the ribbon is made of soft overlapping sparks
const RIBBON_SAMPLES = 42;
// turns of a ribbon around the others, from the floor to the top
const RIBBON_TURNS = 1.6;

const random = (min: number, max: number) => min + Math.random() * (max - min);

const goldOr = (other: Sprite, goldChance: number): Sprite =>
  Math.random() < goldChance ? SPRITES.gold : other;

export class RingParticles {
  private particles: Particle[] = [];
  private sprites = [
    makeSprite('rgba(255, 200, 80, 0.9)'),
    makeSprite('rgba(100, 220, 255, 0.9)'),
    makeSprite('rgba(255, 250, 235, 0.9)'),
    ...RAINBOW_HUES.map(hue => makeSprite(`hsla(${hue}, 100%, 65%, 0.9)`))
  ];
  private beams: Beam[] = [];
  private debts = { ember: 0, streak: 0, mote: 0, socket: 0 };

  update(dt: number, ring: RingShape, isReducedMotion: boolean) {
    if (!isReducedMotion) {
      const ambient = ring.ambient;
      this.emit(
        'ember',
        (EMBER_RATE + EMBER_RATE_WHEN_TURNING * ring.energy) * ambient,
        dt,
        () => this.spawnEmber(ring)
      );
      this.emit(
        'streak',
        STREAK_RATE * (1 + 2 * ring.energy) * ambient,
        dt,
        () => this.spawnStreak(ring)
      );
      this.emit('mote', MOTE_RATE * ambient, dt, () => this.spawnMote(ring));
      this.emit(
        'socket',
        SOCKET_RATE * Math.min(ring.deckCount, 16) * ambient,
        dt,
        () => this.spawnSocketSpark(ring)
      );
    }

    for (const beam of this.beams) beam.age += dt;
    this.beams = this.beams.filter(beam => beam.age < beam.life);

    const turn = ring.angularVelocity * dt;
    const friction = Math.exp(-dt * 1.5);
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      // sparks slow down sideways, and keep floating up
      p.vx *= friction;
      p.vz *= friction;
      p.vy = p.vy * friction - p.buoyancy * dt;
      // the turning ring drags the sparks near it along
      if (p.drag > 0 && turn !== 0) {
        const angle = turn * p.drag;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const x = p.x * cos + p.z * sin;
        p.z = p.z * cos - p.x * sin;
        p.x = x;
      }
    }
    this.particles = this.particles.filter(p => p.age < p.life);
  }

  /** removes every spark, e.g. when the ring changes size and they would float off it */
  clear() {
    this.particles = [];
    this.beams = [];
  }

  /** a beam of rainbow light where a deck appears, and sparks gushing out of it */
  emerge(ring: RingShape, deck: number, isFinale: boolean) {
    this.beams.push({
      deck,
      age: 0,
      life: isFinale ? 1.1 : 0.8,
      size: isFinale ? 1.35 : 1,
      seed: Math.random() * 100
    });
    const angle = deck * ring.step - ring.rotation;
    const x = Math.sin(angle) * ring.radius;
    const z = Math.cos(angle) * ring.radius;
    const count = isFinale ? 80 : 32;
    for (let i = 0; i < count; i++) {
      const direction = Math.random() * Math.PI * 2;
      const spread = random(20, isFinale ? 220 : 150);
      this.add({
        x: x + random(-0.3, 0.3) * ring.cardWidth,
        y: ring.floorY,
        z,
        vx: Math.cos(direction) * spread,
        vy: -random(180, isFinale ? 620 : 480),
        vz: Math.sin(direction) * spread,
        age: 0,
        life: random(0.7, 1.5),
        size: random(9, 20),
        stretch: random(1, 2),
        sprite: RAINBOW_START + Math.floor(Math.random() * RAINBOW_HUES.length),
        // a fountain: they fall back down
        buoyancy: -320,
        seed: Math.random() * 100,
        drag: 0
      });
    }
  }

  /** a burst of sparks from the deck at the front */
  burst(ring: RingShape, count = 70) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = random(80, 340);
      this.add({
        x: random(-0.5, 0.5) * ring.cardWidth,
        y: random(-0.5, 0.5) * ring.cardHeight,
        z: ring.radius + 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        vz: random(0, 160),
        age: 0,
        life: random(0.5, 1.2),
        size: random(12, 26),
        stretch: 1,
        sprite: goldOr(SPRITES.white, 0.6),
        buoyancy: 18,
        seed: Math.random() * 100,
        drag: 0
      });
    }
  }

  private emit(
    kind: keyof RingParticles['debts'],
    rate: number,
    dt: number,
    spawn: () => void
  ) {
    this.debts[kind] += rate * dt;
    while (this.debts[kind] >= 1) {
      this.debts[kind]--;
      spawn();
    }
  }

  // drifts up from anywhere on the circle
  private spawnEmber(ring: RingShape) {
    const angle = Math.random() * Math.PI * 2;
    // most rise from the ring, the others from anywhere on the circle
    const d =
      Math.random() < 0.55
        ? ring.radius * random(0.9, 1.15)
        : ring.radius * Math.sqrt(random(0.15, 1.45));
    this.add({
      x: Math.sin(angle) * d,
      y: ring.floorY,
      z: Math.cos(angle) * d,
      vx: random(-12, 12),
      vy: -random(35, 110) * (1 + ring.energy),
      vz: random(-12, 12),
      age: 0,
      life: random(2.2, 4.8),
      size: random(9, 22),
      stretch: 1,
      sprite: goldOr(SPRITES.cyan, 0.7),
      buoyancy: random(10, 30),
      seed: Math.random() * 100,
      drag: random(0.4, 0.9)
    });
  }

  // shoots up from the ring where the decks stand
  private spawnStreak(ring: RingShape) {
    const angle = Math.random() * Math.PI * 2;
    const distance = ring.radius * random(0.97, 1.03);
    this.add({
      x: Math.sin(angle) * distance,
      y: ring.floorY,
      z: Math.cos(angle) * distance,
      vx: 0,
      vy: -random(220, 420),
      vz: 0,
      age: 0,
      life: random(0.9, 1.6),
      size: random(6, 10),
      stretch: random(4, 7),
      sprite: goldOr(SPRITES.white, 0.5),
      buoyancy: 60,
      seed: Math.random() * 100,
      drag: 1
    });
  }

  // rises in the light behind the deck at the front
  private spawnMote(ring: RingShape) {
    this.add({
      x: random(-0.7, 0.7) * ring.cardWidth,
      y: ring.floorY,
      z: ring.radius - random(10, 60),
      vx: random(-6, 6),
      vy: -random(40, 90),
      vz: 0,
      age: 0,
      life: random(2.2, 3.8),
      size: random(10, 20),
      stretch: 1,
      sprite: goldOr(SPRITES.white, 0.5),
      buoyancy: 18,
      seed: Math.random() * 100,
      drag: 0
    });
  }

  // rises from the socket of a deck into the gap under it, as if it held the deck up
  private spawnSocketSpark(ring: RingShape) {
    if (!ring.deckCount) return;
    const deck = Math.floor(Math.random() * ring.deckCount);
    const angle =
      deck * ring.step -
      ring.rotation +
      random(-0.25, 0.25) * (ring.cardWidth / ring.radius);
    const distance = ring.radius * random(0.99, 1.01);
    const life = random(0.5, 0.9);
    this.add({
      x: Math.sin(angle) * distance,
      y: ring.floorY,
      z: Math.cos(angle) * distance,
      vx: 0,
      vy: -(ring.lift * random(1.2, 1.8)) / life,
      vz: 0,
      age: 0,
      life,
      size: random(7, 12),
      stretch: random(1.5, 3),
      sprite: goldOr(SPRITES.cyan, 0.6),
      buoyancy: 0,
      seed: Math.random() * 100,
      drag: 1
    });
  }

  private add(particle: Particle) {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push(particle);
  }

  /** draws the sparks behind the center of the ring, or the ones in front of it */
  draw(
    ctx: CanvasRenderingContext2D,
    layer: 'back' | 'front',
    project: Projection,
    time: number,
    ring: RingShape
  ) {
    ctx.globalCompositeOperation = 'lighter';
    this.drawBeams(ctx, layer, project, ring);
    for (const p of this.particles) {
      if (layer === 'front' ? p.z < 0 : p.z >= 0) continue;
      const point = project(p.x, p.y, p.z);
      const progress = p.age / p.life;
      // fades in quickly and out slowly
      const fade = Math.min(1, progress * 8) * (1 - progress) ** 1.5;
      const flicker = 0.8 + 0.2 * Math.sin(time * 9 + p.seed);
      const alpha = fade * flicker;
      if (alpha <= 0.01) continue;
      const size = p.size * point.scale;
      const length = size * p.stretch;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        this.sprites[p.sprite],
        point.x - size / 2,
        // a streak trails below the spark, which goes up
        point.y - size / 2,
        size,
        length
      );
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawBeams(
    ctx: CanvasRenderingContext2D,
    layer: 'back' | 'front',
    project: Projection,
    ring: RingShape
  ) {
    for (const beam of this.beams) {
      const angle = beam.deck * ring.step - ring.rotation;
      const centerX = Math.sin(angle) * ring.radius;
      const centerZ = Math.cos(angle) * ring.radius;
      const t = beam.age / beam.life;
      const height = ring.cardHeight * 2.4 * beam.size;
      // the heads fly up fast and slow down near the top, the tails follow
      const head = height * (1 - (1 - Math.min(1, t * 1.35)) ** 2.2);
      const length = height * 0.8;
      const fade = Math.min(1, t * 10) * (1 - t) ** 1.1;
      const spread = ring.cardWidth * 0.36 * beam.size;
      const sparkSize = ring.cardWidth * 0.17 * beam.size;

      for (let ribbon = 0; ribbon < RIBBONS; ribbon++) {
        const phase = (ribbon / RIBBONS) * Math.PI * 2 + beam.seed;
        for (let i = 0; i <= RIBBON_SAMPLES; i++) {
          // 0 at the tail, 1 at the head
          const u = i / RIBBON_SAMPLES;
          const h = head - length * (1 - u);
          if (h < 0) continue;
          const theta =
            (h / height) * RIBBON_TURNS * Math.PI * 2 + phase + beam.age * 4;
          // the ribbons draw closer together as they rise
          const r = spread * (1 - 0.6 * (h / height));
          const x = centerX + Math.cos(theta) * r;
          const z = centerZ + Math.sin(theta) * r;
          if (layer === 'front' ? z < 0 : z >= 0) continue;
          const point = project(x, ring.floorY - h, z);
          // streaks of brighter and dimmer light flowing along the ribbon
          const texture =
            0.35 +
            0.65 *
              Math.abs(
                Math.sin(h * 0.07 + ribbon * 2.1 + beam.seed) *
                  Math.sin(h * 0.023 - beam.age * 7)
              );
          // a twisting ribbon is thinner when seen from its edge
          const twist = 0.35 + 0.65 * Math.abs(Math.sin(theta));
          const size = sparkSize * twist * (0.45 + 0.55 * u) * point.scale;
          ctx.globalAlpha = 0.38 * fade * u ** 0.8 * texture;
          ctx.drawImage(
            this.sprites[
              RAINBOW_START +
                ((ribbon * 2 + Math.floor(u * RAINBOW_HUES.length)) %
                  RAINBOW_HUES.length)
            ],
            point.x - size / 2,
            point.y - size * 0.8,
            size,
            size * 1.6
          );
          // a bright spark leads each ribbon
          if (i === RIBBON_SAMPLES) {
            const headSize = sparkSize * 1.3 * point.scale;
            ctx.globalAlpha = 0.8 * fade;
            ctx.drawImage(
              this.sprites[SPRITES.white],
              point.x - headSize / 2,
              point.y - headSize / 2,
              headSize,
              headSize
            );
          }
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}
