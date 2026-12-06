<script setup lang="ts">
import gsap from 'gsap';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { useGameUi } from '../composables/useGameClient';

const { player } = defineProps<{ player: PlayerViewModel }>();

const ui = useGameUi();

// reserved cards are face down for both players, so the zone only needs how many there are
const reservedCards = computed(() =>
  Array.from({ length: player.reserveSize }, (_, index) => index)
);

const GLOW_COLOR = '255, 212, 59';

// .player-mana relies on the CSS `scale` property, which gsap would fold into its own transform,
// so we pulse an inner wrapper instead
const manaPulseEl = useTemplateRef('manaPulse');
watch(
  () => player.mana,
  (mana, previousMana) => {
    if (!manaPulseEl.value || mana === previousMana) return;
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
        <rt-mana>{{ player.mana }}</rt-mana>
      </div>
    </div>
    <!-- keyed by player so that swapping perspective (sandbox) remounts the group instead of playing enter fx for every card -->
    <TransitionGroup :key="player.id" :css="false" @enter="onCardEnter">
      <div
        v-for="index in reservedCards"
        :key="index"
        class="reserve-card"
        :style="{ '--child-index': index }"
      />
    </TransitionGroup>
    <div
      v-if="player.reserveSize > 0"
      class="reserve-count"
      :title="`${player.reserveSize} card(s) in Reserve, added to the hand next turn`"
    >
      {{ player.reserveSize }}
    </div>
  </div>
</template>

<style scoped>
.reserve-zone {
  width: 350px;
  position: relative;
  height: var(--card-small-v3-height);
  display: flex;
  align-items: center;
}

.reserve-card {
  position: absolute;
  top: 0;
  left: calc(60px + var(--child-index) * 30px);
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

.player-mana {
  font-size: 10px;
  scale: 3;
  translate: -15px 0;
  & * {
    -webkit-text-stroke: 2px black !important;
  }
}
</style>
