<script setup lang="ts">
import gsap from 'gsap';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { useGameUi, useMyPlayer } from '../composables/useGameClient';
import { useDropTargetHover } from '../composables/useDropTargetHover';
import UiSimpleTooltip from '@/ui/components/UiSimpleTooltip.vue';
import { useManaSupplyFx } from '../composables/useManaSupplyFx';

const { player } = defineProps<{ player: PlayerViewModel }>();

const ui = useGameUi();

// reserved cards are face down for both players, so the zone only needs how many there are
const reservedCards = computed(() =>
  Array.from({ length: player.reserveSize }, (_, index) => index)
);

const GLOW_COLOR = '255, 212, 59';

const myPlayer = useMyPlayer();
const isMine = computed(() => player.equals(myPlayer.value));

// what dropping the dragged card on the valid target under it would spend
const { hoveredDropTargetId } = useDropTargetHover();
const previewedCost = computed(() => {
  if (!isMine.value) return null;
  if (!ui.value.draggedCard || !hoveredDropTargetId.value) return null;
  return ui.value.draggedCard.upfrontCost || null;
});

const tooltipText = computed(() => {
  const count = player.reserveSize ? ` (${player.reserveSize})` : '';
  return isMine.value
    ? `Reserve${count}: cards here join your hand at the start of your next turn.`
    : `Opponent's Reserve${count}: cards here join their hand at the start of their next turn.`;
});

// .player-mana relies on the CSS `scale` property, which gsap would fold into its own transform,
// so we pulse an inner wrapper instead
const manaPulseEl = useTemplateRef('manaPulse');

// at the start of the turn the counter fills up as the hand supplies the mana, and pulses itself as it does
const { displayedMana } = useManaSupplyFx(() => player, manaPulseEl);
const shownMana = computed(() => displayedMana.value ?? player.mana);

watch(
  () => player.mana,
  (mana, previousMana) => {
    if (!manaPulseEl.value || mana === previousMana) return;
    if (displayedMana.value !== null) return;
    gsap.fromTo(
      manaPulseEl.value,
      { scale: 1 },
      { scale: 1.5, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.out' }
    );
  }
);

const onCardEnter = (el: Element, done: () => void) => {
  const card = el as HTMLElement;
  const tl = gsap.timeline({
    onComplete() {
      gsap.set(card, { clearProps: 'transform,filter,opacity,visibility' });
      done();
    }
  });

  // slam down onto the zone, then wobble back into shape
  tl.fromTo(
    card,
    {
      y: -60,
      scale: 1.8,
      rotation: gsap.utils.random(-15, 15),
      autoAlpha: 0,
      filter: `brightness(3) drop-shadow(0 0 0px rgba(${GLOW_COLOR}, 0))`
    },
    {
      y: 0,
      scale: 1,
      rotation: 0,
      autoAlpha: 1,
      filter: `brightness(2) drop-shadow(0 0 14px rgba(${GLOW_COLOR}, 1))`,
      duration: 0.35,
      ease: 'power3.in'
    }
  );
  tl.addLabel('impact');
  tl.to(
    card,
    { scaleX: 1.15, scaleY: 0.85, duration: 0.07, ease: 'power1.out' },
    'impact'
  );
  tl.to(card, {
    scaleX: 1,
    scaleY: 1,
    duration: 0.6,
    ease: 'elastic.out(1.2, 0.35)'
  });
  tl.to(
    card,
    {
      filter: `brightness(1) drop-shadow(0 0 0px rgba(${GLOW_COLOR}, 0))`,
      duration: 0.7,
      ease: 'power2.out'
    },
    'impact+=0.1'
  );
};
</script>

<template>
  <div
    v-if="ui.displayedElements.reserveZone"
    class="reserve-zone"
    :id="ui.DOMSelectors.reserveZone(player.id).id"
  >
    <div
      v-if="ui.displayedElements.mana"
      class="player-mana"
      :id="ui.DOMSelectors.currentMana(player.id).id"
    >
      <div ref="manaPulse">
        <rt-mana>{{ shownMana }}</rt-mana>
      </div>
    </div>
    <Transition name="cost-preview">
      <div v-if="previewedCost" class="cost-preview">-{{ previewedCost }}</div>
    </Transition>
    <UiSimpleTooltip
      side="right"
      :side-offset="8"
      :disabled="!!ui.draggedCard"
    >
      <template #trigger>
        <div
          class="reserve-area"
          :style="{ '--reserve-size': player.reserveSize }"
        >
          <!-- keyed by player so that swapping perspective (sandbox) remounts the group instead of playing enter fx for every card -->
          <TransitionGroup
            :key="player.id"
            :css="false"
            @enter="onCardEnter"
          >
            <div
              v-for="index in reservedCards"
              :key="index"
              class="reserve-card"
              :style="{ '--child-index': index }"
            />
          </TransitionGroup>
          <div v-if="player.reserveSize > 0" class="reserve-count">
            {{ player.reserveSize }}
          </div>
        </div>
      </template>
      {{ tooltipText }}
    </UiSimpleTooltip>
  </div>
</template>

<style scoped>
.reserve-zone {
  /* how far the mana counter moves to the right, from its place beside the board */
  --mana-shift: 0px;
  --reserve-area-left: 60px;

  /* no room left beside the board: the counter goes inside the zone, before the reserved cards.
     On the narrowest screens the zone is cut by the edge, the counter then sticks to that edge */
  @media (min-width: 1024px) and (max-width: 1510px) {
    --mana-shift: max(81px, 753px - 50vw);
    --reserve-area-left: calc(var(--mana-shift) + 29px);
  }

  width: 350px;
  position: relative;
  height: var(--card-small-v3-height);
  display: flex;
  align-items: center;
}

/* the zone itself, beside the mana counter: what the tooltip explains */
.reserve-area {
  position: absolute;
  inset: 0 0 0 var(--reserve-area-left);
}

.reserve-card {
  position: absolute;
  top: 0;
  /* closer to each other when there are too many of them for the zone */
  left: calc(
    var(--child-index) *
      clamp(
        0px,
        (100% - var(--card-small-v3-width)) / max(1, var(--reserve-size) - 1),
        30px
      )
  );
  width: var(--card-small-v3-width);
  height: var(--card-small-v3-height);
  background: url('@/assets/ui/card/v3/card-back.png') no-repeat center;
  background-size: cover;
  border-radius: var(--radius-2);
}

.reserve-count {
  position: absolute;
  right: 0;
  bottom: 0;
  font-size: 24px;
  font-weight: var(--font-weight-9);
  color: white;
  -webkit-text-stroke: 4px black;
  paint-order: stroke fill;
}

.cost-preview {
  position: absolute;
  left: calc(22px + var(--mana-shift));
  top: -16px;
  z-index: 1;
  font-size: 32px;
  font-weight: var(--font-weight-9);
  color: var(--red-5);
  -webkit-text-stroke: 5px black;
  paint-order: stroke fill;
  pointer-events: none;

  &.cost-preview-enter-active {
    transition:
      opacity 0.15s var(--ease-2),
      transform 0.25s var(--ease-elastic-out-3);
  }
  &.cost-preview-leave-active {
    transition: opacity 0.1s var(--ease-2);
  }
  &.cost-preview-enter-from {
    opacity: 0;
    transform: translateY(8px) scale(0.5);
  }
  &.cost-preview-leave-to {
    opacity: 0;
  }
}

.player-mana {
  font-size: 10px;
  scale: 3;
  translate: calc(var(--mana-shift) - 15px) 0;
  & * {
    -webkit-text-stroke: 2px black !important;
  }
}
</style>
