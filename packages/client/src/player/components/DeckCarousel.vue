<script setup lang="ts">
import { useElementSize, useRafFn } from '@vueuse/core';
import { clamp } from 'lodash-es';
import type { UserDeck } from '@/card/composables/useDecks';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import PlayerDeckCard from './PlayerDeckCard.vue';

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
const BOTTOM_SPACE = 100;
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
      (CARD_HEIGHT * 0.8),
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
// vertical center of the front deck
const frontY = computed(
  () => height.value - BOTTOM_SPACE - (CARD_HEIGHT * cardScale.value) / 2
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

const onDeckClick = (index: number) => {
  goTo(index);
  selectSound.value?.play();
  emit('select', decks[index]);
};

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
    const opacity = isOverfull.value
      ? clamp((Math.PI - Math.abs(angle)) / step.value, 0, 1)
      : 1;

    return {
      deck,
      index,
      isFocused: index === focusedIndex.value,
      isHidden: opacity === 0,
      style: {
        transform: `translate(-50%, -50%) rotateY(${angle}rad) translateZ(${radius.value}px) scale(${cardScale.value})`,
        '--brightness': 0.3 + 0.7 * nearness,
        '--opacity': opacity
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
// a disc under the decks, lying at the height of their bottom edge
const floorStyle = computed(() => {
  // its front edge stays close to the front deck, so the bottom of the carousel does not cut it
  const size = radius.value * 2 + cardWidth.value * 0.5;
  return {
    width: `${size}px`,
    height: `${size}px`,
    transform: `translate(-50%, -50%) translateY(${(CARD_HEIGHT * cardScale.value) / 2 + 4}px) rotateX(90deg)`
  };
});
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
    <div class="ring" :style="ringStyle">
      <div class="floor" :style="floorStyle" />
      <div
        v-for="item in items"
        :key="item.deck.id"
        class="item"
        :class="{ focused: item.isFocused, hidden: item.isHidden }"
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
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(
    closest-side,
    hsl(0 0% 0% / 0.35),
    hsl(0 0% 0% / 0.2) 85%,
    hsl(var(--color-primary-hsl) / 0.25) 97%,
    transparent
  );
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
  filter: brightness(var(--brightness));
  opacity: var(--opacity);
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
  filter: brightness(var(--brightness))
    drop-shadow(0 0 30px hsl(0 0% 0% / 0.45));
}
.item:hover .face > :deep(*) {
  translate: 0 -8px;
}

.back {
  position: absolute;
  inset: 0;
  transform: rotateY(180deg);
  background: black;
  mask-image: url(@/assets/ui/card/v3/deck.png);
  mask-size: cover;
}
</style>
