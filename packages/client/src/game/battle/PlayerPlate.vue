<script setup lang="ts">
import { assets } from '@/assets';
import type { BattlePlayer } from './battle';
import EmoteBubble from './EmoteBubble.vue';
import EmoteButton from './EmoteButton.vue';
import type { BoardSkin } from './looks';
import { useBattleStage } from './useBattleStage';
import { usePanels, type PileId } from './usePanels';

/** Who a player is, and how many cards they have where. What they have discarded or banished can be looked at. */
const {
  player,
  skin,
  hasPassed = false,
  shape = 'column'
} = defineProps<{
  player: BattlePlayer;
  skin: BoardSkin;
  /** nobody has done anything since they did: the turn ends if the other player passes too */
  hasPassed?: boolean;
  shape?: 'column' | 'row';
}>();

const { isPhone } = useBattleStage();
const { openPile } = usePanels();

type Count = {
  /** the tutorial finds it with that */
  id?: string;
  icon: string;
  label: string;
  value: number;
  /** its cards can be looked at */
  pile?: PileId;
};
const counts = computed<Count[]>(() => [
  { icon: 'ui/hand', label: 'Cards in hand', value: player.handSize },
  {
    id: `main-deck-${player.id}`,
    icon: 'ui/deck',
    label: 'Cards left in deck',
    value: player.remainingCardsInMainDeck
  },
  {
    id: `discard-pile-${player.id}`,
    icon: 'ui/discard-pile',
    label: 'Discard pile',
    value: player.discardPile.length,
    pile: 'discardPile'
  },
  {
    id: `banish-pile-${player.id}`,
    icon: 'ui/banish-pile',
    label: 'Banished cards',
    value: player.banishPile.length,
    pile: 'banishPile'
  }
]);
</script>

<template>
  <section
    class="plate"
    :class="[shape, player.side]"
    :style="{ '--trim': skin.trim, '--trim-deep': skin.trimDeep }"
    :aria-label="player.name"
  >
    <div class="avatar">
      <img :src="assets[`avatars/${player.avatar}`].path" alt="" />
      <Transition name="passed">
        <b v-if="hasPassed" class="outlined passed" role="status">Passed</b>
      </Transition>
      <EmoteBubble :player="player" />
    </div>
    <p class="name outlined">{{ player.name }}</p>
    <ul class="counts">
      <li v-for="count in counts" :id="count.id" :key="count.icon">
        <component
          :is="count.pile && !isPhone ? 'button' : 'span'"
          class="count"
          :aria-label="`${count.label}: ${count.value}`"
          :title="isPhone ? undefined : count.label"
          @click="!isPhone && count.pile && openPile(player.side, count.pile)"
        >
          <img :src="assets[count.icon].path" alt="" />
          {{ count.value }}
        </component>
      </li>
    </ul>
    <!-- the counts are too small for a finger: all of it opens the piles -->
    <button
      v-if="isPhone"
      class="opener"
      :aria-label="`The discarded and banished cards of ${player.name}`"
      @click="openPile(player.side, 'discardPile')"
    />
    <EmoteButton v-if="player.side === 'mine'" class="emotes" />
  </section>
</template>

<style scoped lang="postcss">
.plate {
  position: relative;
  --size: 1;
  --p: calc(var(--u) * var(--size));
  display: grid;
  justify-items: center;
  gap: calc(var(--p) * 3);
}
.avatar {
  grid-area: avatar;
  width: calc(var(--p) * var(--avatar, 94));
  position: relative;
  > img {
    display: block;
    width: 100%;
    filter: drop-shadow(0 calc(var(--p) * 3) calc(var(--p) * 4) #0d0a11cc);
  }
}
/* across the portrait */
.passed {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  padding: 0.25em 0.9em;
  font: 800 calc(var(--p) * var(--avatar, 94) * 0.24) / 1 var(--display);
  color: #fff1d4;
  background: linear-gradient(#7a5da8, #4b3671);
  box-shadow:
    0 calc(var(--u) * -1.5) #cbb0f5,
    0 calc(var(--u) * 1.5) #cbb0f5;
  --stroke: 3;
}
.passed-enter-active,
.passed-leave-active {
  transition:
    opacity 0.15s ease,
    scale 0.25s var(--ease-out-3);
}
.passed-enter-from {
  opacity: 0;
  scale: 1.8;
}
.passed-leave-to {
  opacity: 0;
}
.emotes {
  position: absolute;
  left: 0;
  bottom: calc(100% + var(--u) * 10);
}
.opener {
  position: absolute;
  inset: calc(var(--u) * -4);
}
.name {
  grid-area: name;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding-inline: 0.2em;
  font: 700 calc(var(--p) * var(--name, 24)) / 1.1 var(--display);
  color: var(--gold);
}
.counts {
  grid-area: counts;
  display: grid;
  grid-template-columns: repeat(2, auto);
  gap: calc(var(--p) * 4);
  font-size: calc(var(--p) * var(--count, 16));
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  .count {
    display: flex;
    align-items: center;
    gap: 0.25em;
    padding: 0.15em 0.4em 0.15em 0.25em;
    background: #17131dd9;
    box-shadow: inset 0 0 0 calc(var(--u) * 1) var(--trim-deep);
    line-height: 1.2;
  }
  button.count:hover {
    filter: brightness(1.35);
  }
  img {
    width: 1.35em;
  }
}

.column {
  grid-template: 'avatar' 'name' 'counts';
  /* the edge of the screen is above one and under the other */
  &.mine {
    grid-template: 'counts' 'name' 'avatar';
  }
}

.row {
  grid-template:
    'avatar name'
    'avatar counts'
    / auto 1fr;
  justify-items: start;
  align-content: center;
  column-gap: calc(var(--p) * 8);
  row-gap: calc(var(--p) * 3);
}
</style>
