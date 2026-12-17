<script setup lang="ts">
import {
  useElementSize,
  usePreferredReducedMotion,
  useRafFn
} from '@vueuse/core';
import { clamp } from 'lodash-es';
import type { UserDeck } from '@/card/composables/useDecks';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import PlayerDeckCard from './PlayerDeckCard.vue';
import MagicCircle, {
  type MagicCircleState
} from './deck-carousel/MagicCircle.vue';
import { RingParticles, type RingShape } from './deck-carousel/ringParticles';

/**
 * Shows decks spread around a 3D ring seen from slightly above. The ring turns one deck at a time
 * with the mouse wheel and the arrow keys, or with a drag or a swipe, and always stops on a deck.
 * Clicking a deck brings it to the front and emits `select`.
 */
const { decks } = defineProps<{ decks: UserDeck[] }>();
const emit = defineEmits<{ select: [deck: UserDeck] }>();
// index of the deck at the front of the ring
const focusedIndex = defineModel<number>('focusedIndex', { default: 0 });

defineSlots<{
  // replaces the deck card, e.g. to add a highlight around the selected deck
  default?(props: { deck: UserDeck; index: number; isFocused: boolean }): any;
}>();

// size of PlayerDeckCard
const CARD_WIDTH = 226;
const CARD_HEIGHT = 282;
// room under the front deck, for labels the slot puts below its deck
const BOTTOM_SPACE = 50;
// gap between the magic circle and the bottom of the decks floating above it, at full size
const LIFT = 80;
// how far the back of the ring rises above its front, as a fraction of its radius
const TILT = 0.3;
// distance from the viewer to the front of the ring, as a multiple of its radius.
// The higher, the flatter: at 3, a deck at the back looks 60% of the size of the front one
const PERSPECTIVE = 3;
// radius of the ring, as a fraction of the screen width, when its decks do not need more
const RADIUS = 0.35;
// drag distance under which a press stays a click
const DRAG_THRESHOLD = 6;
// wheel distance that turns the ring by one deck
const WHEEL_STEP = 60;
// minimum time between two one-deck turns of the wheel, so a trackpad's inertia does not spin the ring
const WHEEL_COOLDOWN = 120;
// how long the ring takes to turn by one deck and snap onto it, in ms
const TURN_DURATION = 380;

const root = useTemplateRef('root');
const { width, height } = useElementSize(root);

const rotateSound = useSoundEffect('card-hover', { volume: 0.4, throttle: 60 });
const selectSound = useSoundEffect('select');

const cardWidth = computed(() => CARD_WIDTH * cardScale.value);
// wide across the screen, wider if the decks need it, but the decks on its sides stay on the screen
const radius = computed(() => {
  // a deck on the side of the ring is this far from the center of the screen, per pixel of radius
  const sideProjection = PERSPECTIVE / (PERSPECTIVE + 1);
  const max = (width.value - cardWidth.value) / 2 / sideProjection;
  return Math.max(
    Math.min(
      Math.max(
        width.value * RADIUS,
        (decks.length * cardWidth.value * 1.15) / (Math.PI * 2)
      ),
      max
    ),
    cardWidth.value * 1.2
  );
});
const rise = computed(() => Math.min(radius.value * TILT, height.value * 0.3));
// decks shrink on short screens so the front deck and the back of the ring both fit
const cardScale = computed(() =>
  clamp(
    (height.value -
      BOTTOM_SPACE -
      Math.min(width.value * RADIUS * TILT, height.value * 0.3)) /
      (CARD_HEIGHT * 0.8 + LIFT),
    0.45,
    1
  )
);
// decks are spread evenly around the ring. When there are too many to fit side by side,
// the ring only shows as many as fit and the others wait out of sight at the back
const step = computed(() =>
  Math.max(
    (Math.PI * 2) / Math.max(decks.length, 1),
    cardWidth.value / radius.value
  )
);
const isOverfull = computed(
  () => decks.length * step.value > Math.PI * 2 + 0.001
);
// a drag of this many pixels turns the ring by one deck: about the gap between two front decks,
// but no more than a deck's width, or a ring of a few decks would need very long drags
const pixelsPerDeck = computed(() =>
  Math.min(radius.value * step.value, cardWidth.value * 1.2)
);
const lift = computed(() => LIFT * cardScale.value);
// vertical center of the front deck, floating above the circle
const frontY = computed(
  () =>
    height.value -
    BOTTOM_SPACE -
    (CARD_HEIGHT * cardScale.value) / 2 -
    lift.value
);
const perspective = computed(() => radius.value * PERSPECTIVE);
// the viewer stands above the ring, high enough for its back to rise by `rise`
const perspectiveOriginY = computed(() => {
  const backScale = perspective.value / (perspective.value + 2 * radius.value);
  return frontY.value - rise.value / (1 - backScale);
});

const wrap = (value: number) => {
  const count = decks.length;
  return ((value % count) + count) % count;
};

// position of the ring, in decks: n means deck n is at the front. Not wrapped, so the ring can turn
// past the last deck back to the first
const position = ref(focusedIndex.value);
// deck the ring stops on, unwrapped like position
let target = focusedIndex.value;

// overshoots a little, so the ring visibly snaps onto the deck
const easeOutBack = (t: number) => {
  const overshoot = 1.2;
  return 1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;
};

let tween: {
  from: number;
  to: number;
  start: number;
  duration: number;
} | null = null;
const { pause, resume } = useRafFn(
  () => {
    if (!tween) return pause();
    const t = Math.min(1, (performance.now() - tween.start) / tween.duration);
    position.value = tween.from + (tween.to - tween.from) * easeOutBack(t);
    if (t === 1) {
      tween = null;
      pause();
    }
  },
  { immediate: false }
);

const animateTo = (to: number) => {
  const distance = Math.abs(to - position.value);
  tween = {
    from: position.value,
    to,
    start: performance.now(),
    // longer turns take a little longer, but not one TURN_DURATION per deck
    duration: TURN_DURATION * (1 + 0.2 * clamp(distance - 1, 0, 5))
  };
  resume();
};

// `value` is a position: rounded to a deck when animating
const setTarget = (value: number, animate = true) => {
  if (!decks.length) return;
  // a single deck has nowhere to turn to
  target = decks.length === 1 ? 0 : animate ? Math.round(value) : value;
  const index = wrap(Math.round(target));
  if (index !== focusedIndex.value) {
    focusedIndex.value = index;
    rotateSound.value?.play();
  }
  if (animate) animateTo(target);
};

// turns the ring the short way to a deck
const goTo = (index: number) => {
  const from = Math.round(target);
  const count = decks.length;
  setTarget(from + wrap(index - from + count / 2) - count / 2);
};

watch(focusedIndex, index => {
  if (decks.length && index !== wrap(Math.round(target))) goTo(index);
});
watch(
  () => decks.length,
  () => setTarget(target)
);

let wheelDistance = 0;
let lastWheelEventAt = 0;
let lastWheelTurnAt = 0;
const onWheel = (e: WheelEvent) => {
  const now = performance.now();
  // a new gesture starts from zero
  if (now - lastWheelEventAt > 200) wheelDistance = 0;
  lastWheelEventAt = now;

  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  // Firefox can report the distance in lines
  wheelDistance +=
    e.deltaMode === WheelEvent.DOM_DELTA_LINE ? delta * 33 : delta;
  if (Math.abs(wheelDistance) < WHEEL_STEP) return;
  if (now - lastWheelTurnAt < WHEEL_COOLDOWN) return;

  setTarget(Math.round(target) + Math.sign(wheelDistance));
  wheelDistance = 0;
  lastWheelTurnAt = now;
};

let drag: {
  pointerId: number;
  startX: number;
  startPosition: number;
  lastX: number;
  lastTime: number;
  // in pixels per ms
  velocity: number;
  isDragging: boolean;
} | null = null;
// the click that ends a drag must not select a deck
let isClickSuppressed = false;

const onPointerDown = (e: PointerEvent) => {
  if (e.button !== 0 || decks.length < 2) return;
  drag = {
    pointerId: e.pointerId,
    startX: e.clientX,
    startPosition: position.value,
    lastX: e.clientX,
    lastTime: performance.now(),
    velocity: 0,
    isDragging: false
  };
};

const onPointerMove = (e: PointerEvent) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const dx = e.clientX - drag.startX;
  if (!drag.isDragging) {
    if (Math.abs(dx) < DRAG_THRESHOLD) return;
    drag.isDragging = true;
    // only captured once it is a drag, so a plain click still reaches the deck under the pointer
    root.value?.setPointerCapture(e.pointerId);
    tween = null;
    pause();
  }

  const now = performance.now();
  drag.velocity = (e.clientX - drag.lastX) / Math.max(1, now - drag.lastTime);
  drag.lastX = e.clientX;
  drag.lastTime = now;

  position.value = drag.startPosition - dx / pixelsPerDeck.value;
  setTarget(position.value, false);
};

const onPointerUp = (e: PointerEvent) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  if (drag.isDragging) {
    isClickSuppressed = true;
    setTimeout(() => {
      isClickSuppressed = false;
    });
    // a quick flick turns the ring a few more decks, a drag that stopped before release does not
    const velocity = performance.now() - drag.lastTime > 80 ? 0 : drag.velocity;
    const flick = clamp((-velocity * 150) / pixelsPerDeck.value, -3, 3);
    setTarget(position.value + flick);
  }
  drag = null;
};

const onClickCapture = (e: MouseEvent) => {
  if (!isClickSuppressed) return;
  e.stopPropagation();
  e.preventDefault();
};

// effects: the magic circle on the floor, sparks, and the light on the front deck
const reducedMotion = usePreferredReducedMotion();
const fxState: MagicCircleState = {
  rotation: 0,
  step: 1,
  energy: 0,
  pulseAt: -Infinity,
  focusAt: -Infinity,
  introAt: Infinity
};
const particles = new RingParticles();
const backCanvas = useTemplateRef('back-canvas');
const frontCanvas = useTemplateRef('front-canvas');
// index of the deck that flashes after being selected
const flashingIndex = ref<number | null>(null);
let flashTimeout: ReturnType<typeof setTimeout> | undefined;

const floorY = computed(() => (CARD_HEIGHT * cardScale.value) / 2 + lift.value);
const ringShape = (angularVelocity = 0): RingShape => ({
  radius: radius.value,
  floorY: floorY.value,
  lift: lift.value,
  cardWidth: cardWidth.value,
  cardHeight: CARD_HEIGHT * cardScale.value,
  deckCount: decks.length,
  step: step.value,
  rotation: position.value * step.value,
  angularVelocity,
  energy: fxState.energy,
  // the sparks start with the circle lighting up
  ambient: clamp((performance.now() - fxState.introAt) / 400, 0, 1)
});

// intro: the circle lights up, then the decks rise from it in beams of rainbow light, one by one,
// from the back of the ring to the front. The two decks at the same distance from the front rise together
// ms for the circle to light up before the first deck rises
const INTRO_DELAY = 180;
// ms for a deck to rise
const EMERGE_DURATION = 450;
// ms between two decks rising, and between the first and the last, so many decks do not take long
const MAX_STAGGER = 80;
const MAX_STAGGER_SPAN = 420;

const intro = {
  start: null as number | null,
  end: 0,
  // order in which the decks rise, by deck id: 0 rises first
  ranks: new Map<string, number>(),
  lastRank: 0,
  stagger: 0,
  // decks whose beam already appeared
  emerged: new Set<string>()
};
// time of the current frame of the intro, so the decks' styles follow it
const introNow = ref(0);
const isIntroDone = ref(false);
const emergeSound = useSoundEffect('card-hover', { volume: 0.3, throttle: 50 });
const finaleSound = useSoundEffect('play-card', { volume: 0.6 });

const startIntro = () => {
  const now = performance.now();
  intro.start = now;
  fxState.introAt = now;
  introNow.value = now;
  if (reducedMotion.value === 'reduce') {
    isIntroDone.value = true;
    return;
  }
  const count = decks.length;
  // distance from the front: the back of the ring rises first
  const distances = decks.map((_, index) =>
    Math.abs(wrap(index - focusedIndex.value + count / 2) - count / 2)
  );
  const farthest = Math.max(...distances);
  decks.forEach((deck, index) =>
    intro.ranks.set(deck.id, Math.round(farthest - distances[index]))
  );
  intro.lastRank = Math.round(farthest);
  intro.stagger = Math.min(
    MAX_STAGGER,
    MAX_STAGGER_SPAN / Math.max(intro.lastRank, 1)
  );
  intro.end =
    now + INTRO_DELAY + intro.lastRank * intro.stagger + EMERGE_DURATION;
};
watch(
  () => decks.length > 0 && width.value > 0,
  isReady => {
    if (isReady && intro.start === null) startIntro();
  },
  { immediate: true }
);

// 0 until a deck starts rising, 1 once it has risen
const emergence = (deck: UserDeck) => {
  if (isIntroDone.value) return 1;
  if (intro.start === null) return 0;
  const rank = intro.ranks.get(deck.id);
  // a deck added during the intro is just there
  if (rank === undefined) return 1;
  return clamp(
    (introNow.value - intro.start - INTRO_DELAY - rank * intro.stagger) /
      EMERGE_DURATION,
    0,
    1
  );
};

const updateIntro = (now: number) => {
  if (intro.start === null || isIntroDone.value) return;
  introNow.value = now;
  decks.forEach((deck, index) => {
    if (intro.emerged.has(deck.id) || emergence(deck) === 0) return;
    intro.emerged.add(deck.id);
    const isFinale = intro.ranks.get(deck.id) === intro.lastRank;
    particles.emerge(ringShape(), index, isFinale);
    if (isFinale) {
      fxState.pulseAt = now;
      finaleSound.value?.play();
    } else {
      emergeSound.value?.play();
    }
  });
  if (now >= intro.end) isIntroDone.value = true;
};

// where a point of the ring's space lands on the screen, with the same perspective as the decks
const project = (x: number, y: number, z: number) => {
  const p = perspective.value;
  const originX = width.value / 2;
  const originY = perspectiveOriginY.value;
  const scale = p / (p - (z - radius.value));
  return {
    x: originX + (width.value / 2 + x - originX) * scale,
    y: originY + (frontY.value + y - originY) * scale,
    scale
  };
};

const drawParticles = (
  canvas: HTMLCanvasElement | null,
  layer: 'back' | 'front',
  time: number
) => {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio, 2);
  const w = Math.round(width.value * dpr);
  const h = Math.round(height.value * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  particles.draw(ctx, layer, project, time, ringShape());
};

let lastPosition = position.value;
useRafFn(({ delta }) => {
  const dt = Math.min(delta, 50) / 1000;
  if (dt <= 0) return;
  const isReducedMotion = reducedMotion.value === 'reduce';
  // in decks per second
  const velocity = (position.value - lastPosition) / dt;
  lastPosition = position.value;
  const energy = clamp(Math.abs(velocity) / 5, 0, 1);
  fxState.energy += (energy - fxState.energy) * (1 - Math.exp(-dt * 8));
  fxState.rotation = position.value * step.value;
  fxState.step = step.value;

  updateIntro(performance.now());
  particles.update(dt, ringShape(-velocity * step.value), isReducedMotion);
  const time = performance.now() / 1000;
  drawParticles(backCanvas.value, 'back', time);
  drawParticles(frontCanvas.value, 'front', time);
});

watch(focusedIndex, () => {
  fxState.focusAt = performance.now();
});
watch([width, height], () => particles.clear());

const onDeckClick = (index: number) => {
  goTo(index);
  selectSound.value?.play();
  fxState.pulseAt = performance.now();
  if (reducedMotion.value !== 'reduce') particles.burst(ringShape());
  flashingIndex.value = index;
  clearTimeout(flashTimeout);
  flashTimeout = setTimeout(() => {
    flashingIndex.value = null;
  }, 600);
  emit('select', decks[index]);
};
onBeforeUnmount(() => clearTimeout(flashTimeout));

const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'ArrowLeft') setTarget(Math.round(target) - 1);
  else if (e.key === 'ArrowRight') setTarget(Math.round(target) + 1);
  else return;
  e.preventDefault();
};

const items = computed(() =>
  decks.map((deck, index) => {
    const count = decks.length;
    const offset = wrap(index - position.value + count / 2) - count / 2;
    const angle = offset * step.value;
    // 1 at the front of the ring, 0 at the back
    const nearness = (Math.cos(angle) + 1) / 2;
    // when the decks do not all fit, the ones that do not fade out at the back, where the ring wraps
    const fit = isOverfull.value
      ? clamp((Math.PI - Math.abs(angle)) / step.value, 0, 1)
      : 1;
    const emerge = emergence(deck);
    const rise = 1 - (1 - emerge) ** 3;
    const opacity = fit * clamp(emerge * 4, 0, 1);

    return {
      deck,
      index,
      isFocused: index === focusedIndex.value,
      isHidden: opacity === 0,
      style: {
        transform: `translate(-50%, -50%) rotateY(${angle}rad) translateZ(${radius.value}px) scale(${cardScale.value})`,
        '--brightness': 0.3 + 0.7 * nearness,
        '--opacity': opacity,
        // rises out of the floor, stretching up, and glows while it does
        '--emerge-x': 0.5 + 0.5 * rise,
        '--emerge-y': rise,
        '--emerge-drop': `${(1 - rise) * LIFT}px`,
        '--flash': emerge > 0 && emerge < 1 ? (1 - emerge) ** 2 : 0
      }
    };
  })
);

const sceneStyle = computed(() => ({
  perspective: `${perspective.value}px`,
  perspectiveOrigin: `50% ${perspectiveOriginY.value}px`
}));
const ringStyle = computed(() => ({
  top: `${frontY.value}px`,
  // the front of the ring is on the screen's plane, at its real size
  transform: `translateZ(${-radius.value}px)`
}));
// the magic circle under the decks, lying at the height of their bottom edge.
// It reaches past them, for the band of runes outside the ring
const floorSize = computed(() => radius.value * 2 + cardWidth.value * 1.4);
const floorStyle = computed(() => ({
  width: `${floorSize.value}px`,
  height: `${floorSize.value}px`,
  transform: `translate(-50%, -50%) translateY(${floorY.value}px) rotateX(90deg)`
}));
// a pillar of light behind the deck at the front, standing on the floor
const beamStyle = computed(() => ({
  width: `${cardWidth.value * 1.7}px`,
  height: `${CARD_HEIGHT * cardScale.value * 2.4}px`,
  // a little behind the front deck, in front of the ring's center
  transform: `translate(-50%, -100%) translateY(${floorY.value}px) translateZ(${radius.value - cardWidth.value * 0.4}px)`
}));
</script>

<template>
  <div
    ref="root"
    class="deck-carousel"
    :style="sceneStyle"
    tabindex="0"
    role="listbox"
    aria-orientation="horizontal"
    @wheel.prevent="onWheel"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @click.capture="onClickCapture"
    @keydown="onKeydown"
  >
    <canvas ref="back-canvas" class="particles" />
    <!-- the circle has its own layer under the decks: in the same 3D space, the browser would cut it
    along the decks' planes to sort it with them, which shows as wedges of lighter floor -->
    <div class="ring" :style="ringStyle">
      <div class="floor" :style="floorStyle">
        <MagicCircle :state="fxState" :deck-radius="(radius * 2) / floorSize" />
      </div>
    </div>
    <div class="ring" :style="ringStyle">
      <!-- keyed so it flares again every time a deck comes to the front -->
      <div
        v-if="decks.length && isIntroDone"
        :key="focusedIndex"
        class="beam"
        :style="beamStyle"
      />
      <div
        v-for="item in items"
        :key="item.deck.id"
        class="item"
        :class="{
          focused: item.isFocused,
          hidden: item.isHidden,
          flashing: item.index === flashingIndex
        }"
        :style="item.style"
        role="option"
        :aria-selected="item.isFocused"
        @click="onDeckClick(item.index)"
      >
        <div class="face">
          <slot
            :deck="item.deck"
            :index="item.index"
            :is-focused="item.isFocused"
          >
            <PlayerDeckCard
              :deck="item.deck"
              :card-skin-id="item.deck.cardSkinId ?? undefined"
            />
          </slot>
        </div>
        <div class="back" />
      </div>
    </div>
    <canvas ref="front-canvas" class="particles" />
  </div>
</template>

<style scoped lang="postcss">
.deck-carousel {
  position: relative;
  min-height: 260px;
  overflow: hidden;
  /* horizontal swipes turn the ring, vertical ones still scroll the page */
  touch-action: pan-y;
  user-select: none;
  outline: none;

  &:focus-visible .item.focused .face {
    outline: solid var(--border-size-2) var(--primary);
    outline-offset: 4px;
  }
}

.ring {
  position: absolute;
  left: 50%;
  transform-style: preserve-3d;
}

.floor {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
}

.particles {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

@keyframes beam-flare {
  from {
    opacity: 1;
    scale: 1.35 0.4;
  }
  35% {
    opacity: 1;
  }
  to {
    opacity: 0.75;
    scale: 1 1;
  }
}

@keyframes beam-shimmer {
  to {
    background-position:
      0 0,
      0 -240px;
  }
}

.beam {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  transform-origin: 50% 100%;
  background:
    radial-gradient(
      ellipse 50% 100% at 50% 100%,
      hsl(42 100% 72% / 0.55),
      hsl(42 100% 62% / 0.18) 45%,
      transparent 72%
    ),
    repeating-linear-gradient(
      to top,
      transparent 0 18px,
      hsl(45 100% 85% / 0.08) 18px 22px,
      transparent 22px 60px
    );
  mask-image: linear-gradient(
    to right,
    transparent,
    black 30%,
    black 70%,
    transparent
  );
  filter: blur(4px);
  opacity: 0.75;
  animation:
    beam-flare 0.7s var(--ease-out-3) both,
    beam-shimmer 3s linear infinite;
}

.item {
  position: absolute;
  top: 0;
  left: 0;
  transform-style: preserve-3d;

  &.hidden {
    visibility: hidden;
  }
}

/* brightness and opacity go on the faces: on the item, they would flatten it and show both faces */
.face,
.back {
  backface-visibility: hidden;
  filter: brightness(calc(var(--brightness) + var(--flash, 0) * 2.5));
  opacity: var(--opacity);
  transform-origin: 50% 100%;
  scale: var(--emerge-x, 1) var(--emerge-y, 1);
  translate: 0 var(--emerge-drop, 0px);
}

.face {
  position: relative;
  /* keeps the slot's highlights, drawn behind the deck, on this face */
  isolation: isolate;

  > :deep(*) {
    transition: translate 0.2s var(--ease-2);
  }
}
.item.focused .face {
  filter: brightness(calc(var(--brightness) + var(--flash, 0) * 2.5))
    drop-shadow(0 0 30px hsl(0 0% 0% / 0.45));
}
.item:hover .face > :deep(*) {
  filter: brightness(1.25);
}

.back {
  position: absolute;
  inset: 0;
  transform: rotateY(180deg);
  background: black;
  mask-image: url(@/assets/ui/card/v3/deck.png);
  mask-size: cover;
}

@keyframes deck-shine {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: 0% 0;
  }
}

@keyframes deck-flash {
  from {
    opacity: 0.9;
  }
  to {
    opacity: 0;
  }
}

/* a sheen sweeps across a deck when it comes to the front, and it flashes when selected */
.face::after,
.face::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  mask-image: url(@/assets/ui/card/v3/deck.png);
  mask-size: cover;
  opacity: 0;
}
.item.focused .face::after {
  opacity: 1;
  background: linear-gradient(
      105deg,
      transparent 38%,
      hsl(45 100% 92% / 0.55) 50%,
      transparent 62%
    )
    no-repeat;
  background-size: 250% 100%;
  background-position: 0% 0;
  mix-blend-mode: screen;
  animation: deck-shine 0.9s 0.1s var(--ease-out-3) both;
}
.item.flashing .face::before {
  background: radial-gradient(
    circle at 50% 60%,
    hsl(45 100% 95%),
    hsl(42 100% 70% / 0.6) 60%,
    transparent
  );
  mix-blend-mode: screen;
  animation: deck-flash 0.6s var(--ease-out-2) both;
}

@media (prefers-reduced-motion: reduce) {
  .beam,
  .item.focused .face::after,
  .item.flashing .face::before {
    animation: none;
  }
}
</style>
