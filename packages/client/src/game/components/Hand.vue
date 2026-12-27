<script setup lang="ts">
import {
  useFxEvent,
  useGameClient,
  useGameState,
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
import {
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';

const { playerId } = defineProps<{ playerId: string }>();

const player = usePlayer(playerId);
const ui = useGameUi();
const state = useGameState();
const { client } = useGameClient();

const myPlayer = useMyPlayer();

const isMyHand = computed(() => {
  return playerId === myPlayer.value?.id;
});

// the mulligan modal already displays the hand
const isMulliganing = computed(
  () =>
    state.value.phase.state === GAME_PHASES.DRAW &&
    state.value.interaction.state === INTERACTION_STATES.CHOOSING_CARDS
);

const { incomingCards, incomingCardIds } = useCardToHandFx(() => playerId, {
  isFaceDownInHand: () => false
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

  const hoveredIndexInHand = ui.value.hoveredCardInHand
    ? player.value.hand.findIndex(c => c.equals(ui.value.hoveredCardInHand!))
    : null;

  return player.value.hand.map((card, i) => {
    const isAfterHoveredCard =
      hoveredIndexInHand !== null && i > hoveredIndexInHand ? 1 : 0;
    return {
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

// On short screens the hand would cover the player's base: it is lowered by as much as they overlap,
// and a hovered card goes up by as much on top of its usual offset, so that it is still fully visible.
const HOVER_Y_OFFSET = -190;
const boardOverlap = useHandBoardOverlap(
  useTemplateRef('wrapper'),
  ({ wrapper, board }) => board.bottom - wrapper.top
);
</script>

<template>
  <OnClickOutside
    v-if="!isMulliganing"
    ref="wrapper"
    class="hand-wrapper"
    :options="{ ignore: [`${ui.DOMSelectors.globalActionButtons.selector} *`] }"
  >
    <section
      :id="`hand-${player.id}`"
      class="hand"
      :class="{
        'ui-hidden': !ui.displayedElements.hand,
        'opponent-hand': !isMyHand,
        hoverable: state.phase.state !== GAME_PHASES.PLAY_CARD
      }"
      :style="{
        '--hand-size': player.hand.length,
        '--hand-offset-y': handOffsetY,
        '--board-overlap': `${boardOverlap}px`
      }"
      ref="hand"
      @mouseleave="ui.unhoverCardInHand"
    >
      <HandCard
        v-for="card in cards"
        :key="card.card.id"
        :card="card.card"
        :is-interactive="isMyHand"
        :hover-y-offset="HOVER_Y_OFFSET - boardOverlap"
        :data-hand-card="card.card.id"
        :class="{ incoming: incomingCardIds.includes(card.card.id) }"
        :style="{
          '--x': `${card.x}px`,
          '--y': `${card.y}px`,
          '--z': card.z,
          '--keyboard-shortcut-right': '50%'
        }"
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
  position: absolute;
  width: calc(1px * v-bind(handWidth));
  left: 50%;
  transform: translateX(-50%);
  /* it stays over the player's base when the hand is lowered: only the cards take the mouse */
  pointer-events: none;

  z-index: 10;
}
.hand {
  --pixel-scale: 1;
  position: relative;
  z-index: 1;
  width: 100%;
  transition: transform 0.15s var(--ease-in-3);
  translate: 0 var(--board-overlap);
  height: 200px;
  &.opponent-hand:not(.expanded) {
    position: absolute;
    right: 0;
  }
}

/* hidden until its ghost lands on it, without transition so its slot can be measured while cards keep coming in */
.incoming {
  visibility: hidden;
  transition: none;
}
</style>
