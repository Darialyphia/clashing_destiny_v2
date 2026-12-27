<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import BattleCard from './BattleCard.vue';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import type { BattlePlayer, HandCard } from './battle';
import ReasonBubble from './ReasonBubble.vue';
import HandCardFx from './HandCardFx.vue';
import { useBattleFx } from './useBattleFx';
import { useBattleStage, type StagePoint } from './useBattleStage';
import { useCardDrag } from './useCardDrag';
import { useCardPlay } from './useCardPlay';
import { useChoices } from './useChoices';
import { useHandTuck } from './useHandTuck';
import { useHiddenParts } from './useHiddenParts';
import { useTargeting } from './useTargeting';
import { useUnitOrders } from './useUnitOrders';

/**
 * The player's hand, held at the bottom of the stage. Cards overlap as much as they have to.
 * Where there is no room for it, it's tucked in the corner: a tap brings it to the middle, a tap away puts it back.
 * While one of its cards is dragged to the board, the others go down to leave the board in sight.
 *
 * To read a card, the mouse goes over it. A finger stays on it, slides to the ones next to it, and pulls one up to play it.
 */
const {
  player,
  scale,
  width,
  visible,
  lowered,
  dragScale,
  readScale,
  readAt,
  isTuckable = false
} = defineProps<{
  player: BattlePlayer;
  scale: number;
  /** the room there is for it, in units */
  width: number;
  /** how much of the cards sticks out, in units */
  visible: number;
  /** the same, while a card is dragged */
  lowered: number;
  /** the scale of a card that is dragged */
  dragScale: number;
  /** the scale of the card that is being read */
  readScale: number;
  /** from the bottom of the stage to that card, in units */
  readAt: number;
  isTuckable?: boolean;
}>();

const {
  unit,
  isPhone,
  width: stageWidth,
  isTouchLike,
  toStage
} = useBattleStage();
const CARD = { width: 127, height: 184 };

const play = useCardPlay();
const { dragged, waiting, whyNot, canAfford } = play;
const { current: targetRequest } = useTargeting();
const { isOpen: isChoosing } = useChoices();
const orders = useUnitOrders();
const hand = useTemplateRef('hand');

const { isOpen } = useHandTuck();
const hidden = useHiddenParts();
const isTucked = computed(() => isTuckable && !isOpen.value);
/** a hand that is open over the board makes room for what happens there too */
const isBoardShown = computed(
  () =>
    play.isBoardShown.value ||
    (!isTucked.value &&
      (!!targetRequest.value ||
        isChoosing.value ||
        (isTuckable && orders.isBoardShown.value)))
);
useEventListener(document, 'click', e => {
  if (targetRequest.value) return;
  // what can be used on the board still can, without losing sight of the hand
  const { target } = e;
  if (!(target as Element).closest('button, a, [data-keeps-hand]')) {
    isOpen.value = false;
  }
});
useEventListener(document, 'keydown', e => {
  if (e.key !== 'Escape' || dragged.value || targetRequest.value) return;
  isOpen.value = false;
});

/** In units: a small fan in the bottom right corner, clear of the board. */
const TUCKED = { scale: 0.5, fan: 66, fromEdge: 75, fromBottom: 45 };
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** The card that is read stands upright, all of it in sight. In units, like the places above. */
const reading = computed(() => {
  const growth = readScale / scale;
  return {
    scale: growth,
    y: visible - readAt + CARD.height * scale * (growth / 2 - 1.5)
  };
});

/** Drawn at the size it's shown at, and not enlarged afterwards, that would blur its text. */
const styles = computed(() => ({
  small: { '--pixel-scale': scale * unit.value, '--drawn': 1 },
  large: {
    '--pixel-scale': readScale * unit.value,
    '--drawn': readScale / scale
  }
}));
const read = ref<string | null>(null);
/** that card, and the ones that are still on their way back */
const large = reactive(new Set<string>());
const startReading = (id: string) => {
  read.value = id;
  large.add(id);
};
const stopReading = () => {
  read.value = null;
};
const onTransitionEnd = (event: TransitionEvent, id: string) => {
  if (event.propertyName === '--lift' && read.value !== id) large.delete(id);
};

// --- with a mouse
const onHover = (event: PointerEvent, id: string) => {
  if (!isTouchLike(event) && !isBoardShown.value) startReading(id);
};
const onLeave = (event: PointerEvent, id: string) => {
  if (!isTouchLike(event) && read.value === id) stopReading();
};
// a card that is dragged keeps the pointer: it isn't told that the mouse left its place
watch(isBoardShown, isShown => {
  if (!isShown) return;
  stopReading();
  large.clear();
});

// --- with a finger
/** In milliseconds: a card that is pulled up right away doesn't grow first. */
const READ_DELAY = 70;
/** In units. */
const PULL = 22;
/** A card is rarely pulled straight up: more often toward its place on the board. */
const isGoingUp = ({ x, y }: StagePoint) => -y > Math.abs(x) * 0.5;
let readTimer = 0;
const onPress = (event: PointerEvent, card: HandCard) => {
  if (targetRequest.value) return;
  if (!isTouchLike(event)) return onPointerDown(event, card);
  // the place of a card that is read is over the next one, even if nothing shows there
  const { x } = toStage({ x: event.clientX, y: event.clientY });
  const touched = cardAt(x);
  if (!touched || isBoardShown.value) return;
  onPointerDown(event, touched.item, touched.element);
  window.clearTimeout(readTimer);
  readTimer = window.setTimeout(
    () => startReading(touched.item.id),
    READ_DELAY
  );
};
useEventListener(window, ['pointerup', 'pointercancel'], event => {
  if (!isTouchLike(event as PointerEvent)) return;
  window.clearTimeout(readTimer);
  stopReading();
});
const cardAt = (x: number) => {
  // each card covers the end of the one before
  const isAfterEdge = ({ left }: { left: number }) => x >= left * unit.value;
  const found = cards.value.findLast(isAfterEdge) ?? cards.value[0];
  const element = hand.value?.querySelector<HTMLElement>(
    `[data-card="${found?.card.id}"]`
  );
  return found && element ? { item: found.card, element } : null;
};
const { onPointerDown, isLanding, refusal } = useCardDrag(
  hand,
  () => ({
    width: CARD.width * scale * unit.value,
    height: CARD.height * scale * unit.value,
    dragScale: dragScale / scale
  }),
  {
    isPull: ({ isTouch }, moved) =>
      !(isTouch || isPhone.value) ||
      (moved.y < -PULL * unit.value && isGoingUp(moved)),
    onSlide: ({ x }, moved) => {
      if (isGoingUp(moved)) return null;
      const next = cardAt(x);
      window.clearTimeout(readTimer);
      if (next) startReading(next.item.id);
      return next;
    }
  }
);
// it says why above the hand, where the large card would hide it
watch(refusal, isRefused => {
  window.clearTimeout(readTimer);
  if (isRefused && isPhone.value) stopReading();
});

// --- cards that are drawn come from the deck, one after the other
const DRAW = { duration: 460, between: 90 };
const fx = useBattleFx();
const playSound = usePlaySound();
watch(
  () => player.hand.map(({ id }) => id),
  async (now, before) => {
    const drawn = now.filter(id => !before.includes(id));
    if (!drawn.length) return;
    await nextTick();
    const deck = fx.pointOf('.plate.mine .avatar');
    drawn.forEach((id, index) => {
      const element = hand.value?.querySelector(`[data-card="${id}"]`);
      const place = element && fx.pointOf(element);
      if (!deck || !place) return;
      const away = `${deck.x - place.x}px ${deck.y - place.y}px`;
      const delay = index * DRAW.between;
      fx.animate(
        element,
        [
          { translate: away, scale: 0.3, rotate: '-28deg', opacity: 0 },
          { opacity: 1, offset: 0.15 },
          {
            translate: `0 ${-26 * unit.value}px`,
            scale: 1.05,
            rotate: '2deg',
            offset: 0.75
          },
          { translate: '0 0', scale: 1, rotate: '0deg', opacity: 1 }
        ],
        {
          duration: DRAW.duration,
          delay,
          easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)',
          fill: 'backwards'
        }
      );
      window.setTimeout(() => playSound('move-card-2'), delay);
    });
  }
);

const cards = computed(() => {
  const shown = player.hand.filter(({ id }) => id !== waiting.value?.id);
  // the others close the gap that it leaves
  const held = shown.filter(({ id }) => id !== dragged.value?.id);
  const count = held.length;
  const cardWidth = CARD.width * scale;
  const cardHeight = CARD.height * scale;
  const gaps = Math.max(1, count - 1);
  const step = Math.min(cardWidth * 1.03, (width - cardWidth) / gaps);
  // the cards at the ends are held lower, but not so low that a large hand hides them
  const curve = scale * 1.1 * Math.min(1, 6 / count);

  const tuckedStep = Math.min(15, TUCKED.fan / gaps);
  const tuckedAngle = Math.min(5, 26 / count);
  const tuckedScale = TUCKED.scale / scale;

  const open = (fromMiddle: number) => ({
    x: `${fromMiddle * step * unit.value}px`,
    y: fromMiddle ** 2 * curve,
    angle: fromMiddle * Math.min(1.8, 11 / count),
    scale: 1
  });
  const down = (fromMiddle: number) => ({
    ...open(fromMiddle),
    y: visible - lowered + fromMiddle ** 2 * curve * 0.4
  });
  const tucked = (fromMiddle: number) => {
    const angle = fromMiddle * tuckedAngle;
    // cards turn and shrink around a point under them (see transform-origin): this is how far that takes them
    const reach = cardHeight * tuckedScale;
    const x =
      fromMiddle * tuckedStep -
      TUCKED.fromEdge -
      reach * Math.sin(toRadians(angle));
    const middle = visible - TUCKED.fromBottom - cardHeight / 2;
    return {
      x: `calc(var(--corner) + ${x * unit.value}px)`,
      y:
        middle +
        fromMiddle ** 2 * 0.35 +
        reach * Math.cos(toRadians(angle)) -
        cardHeight,
      angle,
      scale: tuckedScale
    };
  };

  const placeAt = isBoardShown.value ? down : isTucked.value ? tucked : open;

  return shown.map((card, index) => {
    const isDragged = card.id === dragged.value?.id;
    const fromMiddle =
      (isDragged ? index : held.indexOf(card)) - (count - 1) / 2;
    const place = placeAt(fromMiddle);
    return {
      card,
      /** of its place in the open hand, in units from the left of the stage */
      left:
        stageWidth.value / unit.value / 2 + fromMiddle * step - cardWidth / 2,
      isDragged,
      isPlayable: !whyNot(card),
      isDim: !hidden.value.has('costs') && !canAfford(card),
      style: {
        '--x': place.x,
        '--y': `${place.y * unit.value}px`,
        '--angle': `${place.angle}deg`,
        '--scale': place.scale,
        '--index': index,
        zIndex: index
      }
    };
  });
});
</script>

<template>
  <i
    v-if="isTuckable"
    class="veil"
    :class="{ 'is-on': isOpen && !isBoardShown }"
  />
  <section
    :id="`hand-${player.id}`"
    ref="hand"
    class="hand"
    :class="{ 'is-tuckable': isTuckable, 'is-lowered': isBoardShown }"
    aria-label="Your hand"
    :style="{
      height: `${visible * unit}px`,
      '--corner': `calc(${stageWidth / 2}px - var(--safe-right))`,
      '--card-width': `${CARD.width * scale * unit}px`,
      '--card-height': `${CARD.height * scale * unit}px`,
      '--read-scale': reading.scale,
      '--read-y': `${reading.y * unit}px`
    }"
  >
    <button
      v-for="{ card, style, isDragged, isPlayable, isDim } in cards"
      :id="card.id"
      :key="card.id"
      class="card"
      :class="{
        'is-playable': isPlayable,
        'is-enhanced': card.isEnhanced,
        'is-dim': isDim,
        'is-dragged': isDragged,
        'is-merged': isDragged && isLanding,
        'is-refused': refusal?.id === card.id,
        'is-lifted': read === card.id
      }"
      :style="style"
      :aria-label="card.face.name"
      :inert="isTucked"
      :data-card="card.id"
      @pointerenter="onHover($event, card.id)"
      @pointermove="onHover($event, card.id)"
      @pointerleave="onLeave($event, card.id)"
      @transitionend="onTransitionEnd($event, card.id)"
      @pointerdown="onPress($event, card)"
      @dragstart.prevent
      @contextmenu.prevent
    >
      <div
        class="face"
        :style="large.has(card.id) && !isDragged ? styles.large : styles.small"
      >
        <BattleCard :face="card.face" />
        <HandCardFx
          :is-fleeting="card.isFleeting"
          :is-enhanced="card.isEnhanced"
        />
      </div>
    </button>
  </section>
  <ReasonBubble
    class="reason"
    :refusal="refusal"
    :style="{ bottom: `${(visible + 14) * unit}px` }"
  />
  <button
    v-if="isTucked && !targetRequest"
    class="opener"
    :aria-label="`Open your hand: ${player.hand.length} cards`"
    @click="isOpen = true"
  />
</template>

<style scoped lang="postcss">
.hand {
  position: absolute;
  z-index: 5;
  bottom: 0;
  left: 50%;
  width: 0;
}
.card {
  position: absolute;
  top: 0;
  left: calc(var(--card-width) / -2);
  width: var(--card-width);
  height: var(--card-height);
  padding: 0;
  transform: translate(var(--x), var(--y)) rotate(var(--angle))
    scale(var(--scale));
  transform-origin: 50% 150%;
  --move: 0.22s var(--ease-out-3);
  /* the origin too: it's another one while the card is dragged */
  transition:
    transform var(--move),
    transform-origin var(--move),
    --lift 0.15s var(--ease-out-3);
  /* a finger on it moves the card, never the page */
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  &.is-dim {
    filter: brightness(0.62) saturate(0.7);
  }
  /* its shadow, or its glow. Not a filter on the card: that blurs its art as soon as it's turned */
  &::before {
    content: '';
    position: absolute;
    inset: calc(var(--u) * -2);
    border-radius: calc(var(--u) * 8);
    background: #0d0a11;
    filter: blur(calc(var(--u) * 5));
    opacity: 0.75;
  }
  &.is-playable::before {
    background: var(--playable, #7df3ff);
  }
  &.is-enhanced {
    --playable: #ffb52e;
  }
  /* one after the other, like cards that are spread out */
  .is-tuckable & {
    --move: 0.2s var(--ease-out-3) calc(var(--index) * 5ms);
  }
  .is-lowered & {
    --move: 0.2s var(--ease-out-3);
    &::before {
      background: #0d0a11;
    }
  }
  /*
   * The card itself stays in the fan and only what it shows grows:
   * a large card would be in the way of its neighbours, and of the board.
   */
  &::after {
    /* no gap between two cards, where neither would be under the mouse */
    content: '';
    position: absolute;
    inset: 0 calc(var(--u) * -5);
  }
  --size: calc(1 + (var(--read-scale) - 1) * var(--lift));
  --lifted: rotate(calc(var(--angle) * -1 * var(--lift)))
    translateY(calc((var(--read-y) - var(--y)) * var(--lift)));
  &.is-lifted {
    --lift: 1;
    z-index: 20 !important;
  }
  &::before {
    pointer-events: none;
    transform: var(--lifted) scale(var(--size));
    /* the same point as below, from a box that sticks out */
    transform-origin: 50% calc(150% - var(--u) * 4);
  }
  .face {
    pointer-events: none;
    position: absolute;
    /* whatever the size it's drawn at, it turns and grows around the same point */
    left: calc(var(--card-width) * (1 - var(--drawn)) / 2);
    top: calc(var(--card-height) * (1 - var(--drawn)) * 1.5);
    transform: var(--lifted) scale(calc(var(--size) / var(--drawn)));
    transform-origin: 50% 150%;
    /* it never shows its back here. In 3D, its layers would be drawn straight, then blurred when they are turned */
    transform-style: flat;
    &:deep(.card-perspective-wrapper),
    &:deep(.card),
    &:deep(.card-front) {
      transform-style: flat;
      backface-visibility: visible;
      isolation: isolate;
    }
    &:deep(.card-back) {
      display: none;
    }
    /* Chrome sometimes leaves the gradient of these numbers out if they are drawn with the rest */
    &:deep(.dual-text) {
      will-change: transform;
    }
  }
  &.is-dragged {
    z-index: 30 !important;
    transform: translate(var(--drag-x), var(--drag-y)) rotate(0deg)
      scale(var(--drag-scale));
    transform-origin: 50% 50%;
    transition: opacity 0.13s ease-in;
    cursor: grabbing;
    .face {
      transform: perspective(calc(var(--card-width) * 4)) rotateX(var(--lean-x))
        rotateY(var(--lean-y));
      /* the corner that is at the cursor stays there */
      transform-origin: 0 0;
    }
  }
  /* it's now what the board shows */
  &.is-merged {
    opacity: 0;
  }
  &.is-refused .face {
    animation: refuse 0.32s ease;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none !important;
    .face {
      animation: none !important;
    }
  }
}
@keyframes refuse {
  20%,
  60% {
    translate: -3.5% 0;
  }
  40%,
  80% {
    translate: 3.5% 0;
  }
}

/* why the card can't be played */
.reason {
  z-index: 7;
}

/* all of the corner opens it, not only the cards */
.opener {
  position: absolute;
  z-index: 6;
  right: 0;
  bottom: 0;
  width: calc(var(--safe-right) + var(--u) * 150);
  height: calc(var(--u) * 100);
}

/* sets the open hand apart from the board it covers */
.veil {
  position: absolute;
  z-index: 4;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(#0d0a1100 54%, #0d0a11d9 88%);
  opacity: 0;
  transition: opacity 0.18s ease;
  &.is-on {
    opacity: 1;
  }
}
</style>
