<script setup lang="ts">
import { useTransition } from '@vueuse/core';
import type { BattlePlayer } from './battle';
import { FLOW, SPARKS, useBattleFx } from './useBattleFx';

/** What a player can spend now, and the cards that come back to their hand next turn. */
const {
  player,
  cost = 0,
  owed = 0
} = defineProps<{
  player: BattlePlayer;
  /** what the card that is about to be played takes from the mana */
  cost?: number;
  /** what the secrets that are set still need to trigger */
  owed?: number;
}>();
/** one of them wouldn't trigger */
const isShort = computed(() => player.mana - cost < owed);
const MAX_SHOWN = 5;
const shown = computed(() => Math.min(player.reserveSize, MAX_SHOWN));

const fx = useBattleFx();
const coin = useTemplateRef('coin');
const mana = useTransition(() => player.mana, {
  duration: 380,
  // the coins that come from the hand are still on their way
  delay: computed(() => (isRefilled.value ? FLOW : 0))
});
const isRefilled = ref(false);
const bump = (size: number) =>
  fx.animate(
    coin.value,
    [
      { transform: 'none' },
      { transform: `scale(${size})`, offset: 0.3 },
      { transform: 'none' }
    ],
    { duration: 360, easing: 'ease-out' }
  );
watch(
  () => player.mana,
  (now, before) => {
    isRefilled.value = now > before;
    if (!isRefilled.value) return bump(0.8);
    // it's worth what the hand is worth
    const hand = player.side === 'mine' ? '.hand' : '.opponent-hand';
    if (coin.value) {
      fx.flow(hand, coin.value, { colors: SPARKS.gold, count: 40 });
    }
    window.setTimeout(() => {
      bump(1.3);
      if (!coin.value) return;
      fx.burst(coin.value, { colors: SPARKS.gold, count: 20, power: 0.45 });
    }, FLOW);
  },
  { flush: 'sync' }
);
</script>

<template>
  <div class="mana-reserve" :class="player.side">
    <div
      :id="`reserve-zone-${player.id}`"
      class="reserve"
      :aria-label="`${player.reserveSize} cards in the Reserve`"
    >
      <i v-for="n in shown" :key="n" :style="{ '--under': shown - n }" />
      <span v-if="player.reserveSize" class="outlined">
        {{ player.reserveSize }}
      </span>
    </div>
    <div
      :id="`current-mana-${player.id}`"
      ref="coin"
      class="mana"
      :aria-label="`${player.mana} mana`"
    >
      <span class="outlined">{{ Math.round(mana) }}</span>
      <Transition name="cost">
        <b v-if="cost" class="outlined cost">-{{ cost }}</b>
      </Transition>
      <Transition name="owed">
        <b
          v-if="owed"
          class="outlined owed"
          :class="{ 'is-short': isShort }"
          :aria-label="`Your Secrets need ${owed} mana to trigger`"
        >
          {{ owed }}
        </b>
      </Transition>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.mana-reserve {
  --size: 1;
  --p: calc(var(--u) * var(--size));
  display: flex;
  align-items: center;
  gap: calc(var(--p) * 10);
}
.mana {
  position: relative;
  display: grid;
  place-items: center;
  width: calc(var(--p) * 87);
  aspect-ratio: 1;
  background: url('@/assets/ui/card/v3/mana-cost.png') center / 100% 100%;
  image-rendering: pixelated;
  filter: drop-shadow(0 calc(var(--p) * 4) calc(var(--p) * 5) #0d0a11cc);
  span {
    font:
      900 calc(var(--p) * 46) / 1 'Lato',
      sans-serif;
    color: #fff8e4;
    --stroke: calc(var(--size) * 9);
  }
}
.cost {
  position: absolute;
  top: 88%;
  left: 50%;
  translate: -50% 0;
  font:
    900 calc(var(--p) * 44) / 1 'Lato',
    sans-serif;
  color: #ff8f8f;
  --stroke: calc(var(--size) * 9);
}
/* on a corner of the coin: the cost is under it */
.owed {
  position: absolute;
  top: 0;
  right: 0;
  translate: 38% -38%;
  display: grid;
  place-items: center;
  width: calc(var(--p) * 46);
  aspect-ratio: 1;
  font:
    900 calc(var(--p) * 34) / 1 'Lato',
    sans-serif;
  color: #f3e4ff;
  --stroke: calc(var(--size) * 6);
  --edge: #c99bff;
  /* like the mark of the secrets */
  &::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 12%;
    rotate: 45deg;
    background: #4a2470;
    box-shadow:
      0 0 0 calc(var(--p) * 3) var(--edge),
      0 0 calc(var(--p) * 14) #a95cff;
  }
  &.is-short {
    --edge: #ff5d5d;
    color: #ffb0b0;
  }
}
.owed-enter-active,
.owed-leave-active {
  transition:
    opacity 0.2s ease,
    scale 0.25s var(--ease-out-3);
}
.owed-enter-from,
.owed-leave-to {
  opacity: 0;
  scale: 2;
}
.cost-enter-active,
.cost-leave-active {
  transition:
    opacity 0.12s ease,
    translate 0.16s var(--ease-out-3);
}
.cost-enter-from,
.cost-leave-to {
  opacity: 0;
  translate: -50% -40%;
}
.mine .mana {
  filter: drop-shadow(0 calc(var(--p) * 4) calc(var(--p) * 5) #0d0a11cc)
    drop-shadow(0 0 calc(var(--p) * 10) #ffb84d80);
}
.reserve {
  position: relative;
  width: calc(var(--p) * 118);
  height: calc(var(--p) * 81);
  background: url('@/assets/ui/board-small-card-slot.png') right center /
    calc(var(--p) * 97) 100% no-repeat;
  i {
    position: absolute;
    top: 0;
    /* the pile leans away from the mana */
    right: calc(var(--under) * var(--p) * 6);
    width: calc(var(--p) * 97);
    height: 100%;
    background: url('@/assets/ui/card/v3/card-back-small.png') center / 100%
      100%;
    image-rendering: pixelated;
    filter: drop-shadow(calc(var(--p) * -2) 0 calc(var(--p) * 1) #0d0a1199);
  }
  span {
    position: absolute;
    right: calc(var(--p) * 2);
    bottom: calc(var(--p) * -8);
    font:
      900 calc(var(--p) * 32) / 1 'Lato',
      sans-serif;
    color: #fff3d0;
    --stroke: calc(var(--size) * 7);
  }
}
</style>
