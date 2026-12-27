<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import BattleCard from './BattleCard.vue';
import {
  usePlaySound,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';
import MetalButton from './MetalButton.vue';
import { useBattleStage } from './useBattleStage';
import { useCardDetails } from './useCardDetails';
import { CARD, useChoiceRoom } from './useChoiceRoom';
import { useChoices, type ArrangeRequest } from './useChoices';
import { TAP_SLOP, useSpentClick, useStageBoxes } from './useDrag';

/**
 * Cards to put back in the deck, in a single line that is the deck itself: what is on its left is drawn first,
 * what is on its right goes under it. A card is dragged along the line, or tapped to change sides.
 */
const { request } = defineProps<{ request: ArrangeRequest }>();

const { unit, isPhone, toStage } = useBattleStage();
const { boxOf } = useStageBoxes();
const { answer } = useChoices();
const details = useCardDetails();
const spendClick = useSpentClick();
const playSound = usePlaySound();
const passSound = useSoundEffect('valid-drop', { volume: 0.6 });

/** its place in the line */
const DECK = 'deck';
const line = ref([...request.cards.map(({ id }) => id), DECK]);
const deckAt = computed(() => line.value.indexOf(DECK));

const roomElement = useTemplateRef<HTMLElement>('place');
const room = useChoiceRoom(roomElement);
/** An empty side still has a place to drop a card, that is this part of one. */
const EMPTY = 0.8;
const sizes = computed(() =>
  isPhone.value
    ? { deck: 56, pad: 8, label: 20, between: 9 }
    : { deck: 130, pad: 20, label: 48, between: 26 }
);
const scale = computed(() => {
  const count = request.cards.length;
  const { deck, pad, label, between } = sizes.value;
  const { width, height, gap, maxScale } = room.value;
  const taken = deck + 2 * between + 4 * pad + gap * (count - 1);
  return Math.min(
    (width - taken) / ((count + EMPTY) * CARD.width),
    (height - 2 * pad - label) / CARD.height,
    maxScale
  );
});
const isReadable = computed(() => scale.value >= room.value.readable);
const listeners = new Map(
  request.cards.map(({ id, face }) => [
    id,
    details.listenersOf(() => ({ face }))
  ])
);

/** In units: where everything on the line is, from the left of the room. */
const layout = computed(() => {
  const { deck, pad, label, between } = sizes.value;
  const { gap } = room.value;
  const card = {
    width: CARD.width * scale.value,
    height: CARD.height * scale.value
  };
  const traySize = (count: number) =>
    2 * pad + (count ? count * (card.width + gap) - gap : card.width * EMPTY);
  const tops = deckAt.value;
  const bottoms = line.value.length - 1 - tops;
  const total = traySize(tops) + traySize(bottoms) + deck + 2 * between;
  const start = (room.value.width - total) / 2 + room.value.toMiddle(total);
  const deckLeft = start + traySize(tops) + between;
  const bottomLeft = deckLeft + deck + between;
  const height = card.height + 2 * pad + label;
  const top = (room.value.height - height) / 2;

  return {
    card,
    height,
    top,
    cardTop: top + pad + label,
    trays: [
      { id: 'top', left: start, width: traySize(tops) },
      { id: 'bottom', left: bottomLeft, width: traySize(bottoms) }
    ],
    deckLeft,
    /** of the middle of each */
    centers: new Map(
      line.value.map((id, index) => {
        if (id === DECK) return [id, deckLeft + deck / 2];
        const isTop = index < tops;
        const place = isTop ? index : index - tops - 1;
        return [
          id,
          (isTop ? start : bottomLeft) +
            pad +
            place * (card.width + gap) +
            card.width / 2
        ];
      })
    )
  };
});
const LABELS: Record<string, string> = { top: 'Top', bottom: 'Bottom' };

const moveTo = (id: string, index: number) => {
  const others = line.value.filter(other => other !== id);
  if (line.value[index] === id || index < 0 || index > others.length) return;
  others.splice(index, 0, id);
  line.value = others;
  passSound.value?.play();
};
const changeSides = (id: string) => {
  // right on the other side of the deck
  moveTo(id, deckAt.value);
};
const onKeydown = (event: KeyboardEvent, id: string) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  moveTo(id, line.value.indexOf(id) + step);
};

// --- dragging
/** in units, from the top left corner of the room to the middle of the card */
const dragged = shallowRef<{ id: string; x: number; y: number } | null>(null);
let press: {
  id: string;
  pointerId: number;
  start: { x: number; y: number };
  /** from the pointer to the middle of the card */
  grab: { x: number; y: number };
} | null = null;

const inRoom = (event: PointerEvent) => {
  const point = toStage({ x: event.clientX, y: event.clientY });
  const { left, top } = boxOf(roomElement.value!);
  return {
    x: (point.x - left) / unit.value,
    y: (point.y - top) / unit.value
  };
};
const onPointerDown = (event: PointerEvent, id: string) => {
  if (press || event.button !== 0) return;
  const { x, y } = inRoom(event);
  press = {
    id,
    pointerId: event.pointerId,
    start: { x: event.clientX, y: event.clientY },
    grab: {
      x: layout.value.centers.get(id)! - x,
      y: layout.value.cardTop + layout.value.card.height / 2 - y
    }
  };
};
useEventListener(window, 'pointermove', event => {
  if (press?.pointerId !== event.pointerId) return;
  const { id, start, grab } = press;
  if (!dragged.value) {
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (moved < TAP_SLOP || details.wasHeld()) return;
    details.close();
    spendClick();
    playSound('card-drag-start');
  }
  const { x, y } = inRoom(event);
  dragged.value = { id, x: x + grab.x, y: y + grab.y };
  const { centers } = layout.value;
  const passed = line.value.filter(
    other => other !== id && centers.get(other)! < dragged.value!.x
  );
  moveTo(id, passed.length);
});
useEventListener(window, ['pointerup', 'pointercancel'], event => {
  if (press?.pointerId !== (event as PointerEvent).pointerId) return;
  press = null;
  if (!dragged.value) return;
  dragged.value = null;
  playSound('move-card');
});

const cards = computed(() =>
  request.cards.map(card => {
    const { card: size, centers, cardTop } = layout.value;
    const isDragged = dragged.value?.id === card.id;
    const at = line.value.indexOf(card.id);
    const middle = isDragged
      ? dragged.value!
      : { x: centers.get(card.id)!, y: cardTop + size.height / 2 };
    const x = (middle.x - size.width / 2) * unit.value;
    const y = (middle.y - size.height / 2) * unit.value;
    return {
      ...card,
      isDragged,
      /** when it's drawn, if it's soon */
      turn: at < deckAt.value ? at + 1 : null,
      style: {
        width: `${size.width * unit.value}px`,
        height: `${size.height * unit.value}px`,
        transform: `translate(${x}px, ${y}px) scale(${isDragged ? 1.05 : 1})`
      }
    };
  })
);
const confirm = () => {
  playSound('select');
  answer('arrange', {
    top: line.value.slice(0, deckAt.value),
    bottom: line.value.slice(deckAt.value + 1)
  });
};
</script>

<template>
  <div ref="place" class="room">
    <template v-if="room.isReady">
      <div
        v-for="tray in layout.trays"
        :key="tray.id"
        class="tray"
        :style="{
          transform: `translate(${tray.left * unit}px, ${layout.top * unit}px)`,
          width: `${tray.width * unit}px`,
          height: `${layout.height * unit}px`,
          '--label': `${sizes.label * unit}px`
        }"
      >
        <strong>{{ LABELS[tray.id] }}</strong>
      </div>
      <i
        class="deck"
        :style="{
          width: `${sizes.deck * unit}px`,
          transform: `translate(${layout.deckLeft * unit}px, calc(${(layout.top + layout.height / 2) * unit}px - 50%))`
        }"
      />
      <button
        v-for="card in cards"
        :key="card.id"
        class="card"
        :class="{ 'is-dragged': card.isDragged }"
        :style="card.style"
        :aria-label="`${card.face.name}: ${card.turn ? `card ${card.turn} from the top` : 'at the bottom'}`"
        v-on="isReadable ? {} : listeners.get(card.id)!"
        @pointerdown="onPointerDown($event, card.id)"
        @click="changeSides(card.id)"
        @keydown="onKeydown($event, card.id)"
        @contextmenu.prevent
        @dragstart.prevent
      >
        <BattleCard
          class="face"
          :face="card.face"
          :style="{ '--pixel-scale': scale * unit }"
        />
        <Transition name="turn">
          <b v-if="card.turn" class="turn">{{ card.turn }}</b>
        </Transition>
      </button>
    </template>
  </div>
  <MetalButton class="confirm" label="Confirm" @click="confirm" />
</template>

<style scoped lang="postcss">
.tray,
.deck,
.card {
  position: absolute;
  left: 0;
  top: 0;
  transition:
    transform 0.2s var(--ease-out-3),
    width 0.2s var(--ease-out-3);
}
.tray {
  border-radius: calc(var(--u) * 8);
  background: #2d2833b3;
  box-shadow:
    inset 0 0 0 calc(var(--u) * 1.5) rgb(from var(--gold) r g b / 0.45),
    inset 0 0 calc(var(--u) * 24) #0d0a11;
  strong {
    display: grid;
    place-items: center;
    height: calc(var(--label) + var(--u) * 4);
    font: 700 calc(var(--label) * 0.66) / 1 var(--display);
    color: var(--gold);
  }
}
.deck {
  aspect-ratio: 127 / 184;
  background: url('@/assets/ui/card/v3/card-back.png') center / 100% 100%;
  image-rendering: pixelated;
  /* the cards under it */
  filter: drop-shadow(calc(var(--u) * 2) calc(var(--u) * 2) 0 #4d3324)
    drop-shadow(calc(var(--u) * 2) calc(var(--u) * 2) 0 #2a1c16)
    drop-shadow(0 0 calc(var(--u) * 8) #0d0a11);
}
.card {
  padding: 0;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  filter: drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 5) #0d0a11);
  @media (hover: hover) {
    &:hover {
      filter: drop-shadow(0 0 calc(var(--u) * 3) #a9efff)
        drop-shadow(0 0 calc(var(--u) * 9) #35d6ff);
    }
  }
  &.is-dragged {
    z-index: 2;
    cursor: grabbing;
    transition: none;
    filter: drop-shadow(0 calc(var(--u) * 10) calc(var(--u) * 12) #0d0a11)
      drop-shadow(0 0 calc(var(--u) * 8) #35d6ff);
  }
}
.face {
  pointer-events: none;
}
/* which one is drawn first */
.turn {
  position: absolute;
  bottom: calc(var(--u) * -8);
  left: 50%;
  translate: -50% 0;
  display: grid;
  place-items: center;
  width: calc(var(--u) * 44);
  aspect-ratio: 1;
  border-radius: 50%;
  font: 800 calc(var(--u) * 26) / 1 var(--display);
  color: var(--ink);
  background: linear-gradient(#fff1c9, var(--gold) 60%, var(--bronze));
  box-shadow: 0 0 0 calc(var(--u) * 2) #0d0a11;
  .is-phone & {
    width: calc(var(--u) * 24);
    font-size: calc(var(--u) * 15);
    bottom: calc(var(--u) * -5);
  }
}
.turn-enter-active,
.turn-leave-active {
  transition: scale 0.15s ease;
}
.turn-enter-from,
.turn-leave-to {
  scale: 0;
}
@media (prefers-reduced-motion: reduce) {
  .tray,
  .deck,
  .card {
    transition: none;
  }
}
</style>
