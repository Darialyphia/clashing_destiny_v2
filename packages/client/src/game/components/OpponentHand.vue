<script setup lang="ts">
import {
  useFxEvent,
  useGameClient,
  useGameUi,
  useMyPlayer,
  usePlayer
} from '@/game/composables/useGameClient';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { clamp } from '@game/shared';
import { OnClickOutside } from '@vueuse/components';
import { useElementBounding, useResizeObserver } from '@vueuse/core';
import type { ShallowRef } from 'vue';
import HandCard from './HandCard.vue';
import CardToHandGhost from './CardToHandGhost.vue';
import { useCardToHandFx } from '../composables/useCardToHandFx';
import { useHandBoardOverlap } from '../composables/useHandBoardOverlap';

const { playerId, isRevealed } = defineProps<{
  playerId: string;
  isRevealed: boolean;
}>();

const player = usePlayer(computed(() => playerId));
const ui = useGameUi();
const { client } = useGameClient();

const myPlayer = useMyPlayer();

const isMyHand = computed(() => {
  return playerId === myPlayer.value?.id;
});

const { incomingCards, incomingCardIds } = useCardToHandFx(() => playerId, {
  isFaceDownInHand: card => !isRevealed && !card.isRevealed
});

useFxEvent(FX_EVENTS.CARD_ADD_TO_HAND, async () => {
  // const newCard = e.card as SerializedCard;
  // if (newCard.player !== board.value.playerId) return;
  // // @FIXME this can happen on P1T1, this will probaly go away once mulligan is implemented
  // if (board.value.hand.includes(newCard.id)) return;
  // if (isDefined(e.index)) {
  //   board.value.hand.splice(e.index, 0, newCard.id);
  // } else {
  //   board.value.hand.push(newCard.id);
  // }
  // await nextTick();
  // const el = ui.value.DOMSelectors.cardInHand(
  //   newCard.id,
  //   board.value.playerId
  // ).element;
  // if (el) {
  //   await el.animate(
  //     [
  //       { transform: 'translateY(-50%)', opacity: 0 },
  //       { transform: 'none', opacity: 1 }
  //     ],
  //     {
  //       duration: 300,
  //       easing: 'ease-out'
  //     }
  //   ).finished;
  // }
});
const handContainer = useTemplateRef('hand') as Readonly<
  ShallowRef<HTMLElement | null>
>; // somehow we have to cast it because it makes vue-tsc fail, yet it works in IDE...

const handContainerSize = ref({ w: 0, h: 0 });
const handOffsetY = ref(0);
useResizeObserver(handContainer, async () => {
  await nextTick();
  const el = handContainer.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  handContainerSize.value = { w: rect.width, h: rect.height };

  handOffsetY.value = handContainer.value.clientHeight;
});

const pixelScale = computed(() => {
  let el = handContainer.value;
  if (!el) return 1;
  let scale = getComputedStyle(el).getPropertyValue('--pixel-scale');
  while (!scale) {
    if (!el.parentElement) return 1;
    el = el.parentElement;
    scale = getComputedStyle(el).getPropertyValue('--pixel-scale');
  }

  return parseFloat(scale) || 1;
});

const cardW = computed(() => {
  return (
    parseInt(
      getComputedStyle(document.documentElement).getPropertyValue(
        '--card-v3-width-unitless'
      )
    ) * pixelScale.value
  );
});

const handSize = computed(() => player.value.handSize);

const step = computed(() => {
  if (handSize.value <= 1) return 0;
  const natural =
    (handContainerSize.value.w - cardW.value) / (handSize.value - 1);
  return clamp(natural, 0, cardW.value);
});
const cards = computed(() => {
  if (handSize.value === 0) return [];
  const usedSpan = cardW.value + (handSize.value - 1) * step.value;
  const offset = (handContainerSize.value.w - usedSpan) / 2;

  const hoveredIndexInHand = ui.value.hoveredCardInOpponentHand
    ? player.value.handSlots.findIndex(
        slot => slot.cardId === ui.value.hoveredCardInOpponentHand!.id
      )
    : null;

  // the opponent's unrevealed cards are not sent to the client: those slots have no card
  return player.value.handSlots.map(({ cardId, card }, i) => {
    const isAfterHoveredCard =
      hoveredIndexInHand !== null && i > hoveredIndexInHand ? 1 : 0;

    return {
      cardId,
      card,
      x: i * step.value + offset + (isAfterHoveredCard ? cardW.value : 0),
      y: 0,
      z: i
    };
  });
});

const { width } = useElementBounding(
  () => ui.value.DOMSelectors.boardInner.element
);
const WIDTH_RATIO = 0.75;
const handWidth = ref(width.value * WIDTH_RATIO);

watch(width, v => {
  if (client.value.isPlayingFx) return;
  handWidth.value = Math.min(v * WIDTH_RATIO, window.innerWidth);
});

const isHoverable = computed(
  () => isRevealed || cards.value.some(c => c.card?.isRevealed)
);

// On short screens the hand would cover the opponent's base: it is raised by as much as they overlap,
// and a hovered card comes back down by as much, so that it is fully visible.
const boardOverlap = useHandBoardOverlap(
  useTemplateRef('wrapper'),
  ({ wrapper, board }) => {
    const cardHeight =
      parseInt(
        getComputedStyle(document.documentElement).getPropertyValue(
          '--card-v3-height-unitless'
        )
      ) * pixelScale.value;
    return wrapper.top + cardHeight - board.top;
  }
);
</script>

<template>
  <OnClickOutside
    ref="wrapper"
    class="hand-wrapper"
    :class="{ 'is-hoverable': isHoverable }"
    :options="{ ignore: [`${ui.DOMSelectors.globalActionButtons.selector} *`] }"
  >
    <section
      :id="`hand-${player.id}`"
      class="hand"
      :class="{
        'ui-hidden': !ui.displayedElements.hand,
        'opponent-hand': !isMyHand
      }"
      :style="{
        '--hand-size': player.handSize,
        '--hand-offset-y': handOffsetY,
        '--board-overlap': `${boardOverlap}px`
      }"
      ref="hand"
    >
      <HandCard
        v-for="card in cards"
        :key="card.cardId"
        :is-interactive="isMyHand"
        :card="isRevealed || card.card?.isRevealed ? card.card : undefined"
        :data-hand-card="card.cardId"
        :class="{ incoming: incomingCardIds.includes(card.cardId) }"
        :style="{
          '--x': `${card.x}px`,
          '--y': `${card.y}px`,
          '--z': card.z,
          '--keyboard-shortcut-right': '50%'
        }"
        :hover-y-offset="boardOverlap"
      />
    </section>
  </OnClickOutside>
  <Teleport to="#card-portal">
    <CardToHandGhost
      v-for="card in incomingCards"
      :key="card.cardId"
      :card="card"
    />
  </Teleport>
</template>

<style scoped lang="postcss">
.hand-wrapper {
  position: relative;
  width: calc(1px * v-bind(handWidth));
  left: 50%;
  transform: translateX(-50%);
  height: 50px;
  /* only the cards take the mouse, and only when there is something to see on them */
  pointer-events: none;
  &:not(.is-hoverable) * {
    pointer-events: none;
  }
}
.hand {
  --pixel-scale: 1;
  position: relative;
  z-index: 1;
  width: 100%;
  translate: 0 calc(-1 * var(--board-overlap));
  transition: transform 0.15s var(--ease-elastic-2);
}

/* hidden until its ghost lands on it, without transition so its slot can be measured while cards keep coming in */
.incoming {
  visibility: hidden;
  transition: none;
}
</style>
