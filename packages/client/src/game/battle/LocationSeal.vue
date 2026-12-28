<script setup lang="ts">
import { assets } from '@/assets';
import { leaderOf, scoreId, type BattleField, type BattleSide } from './battle';
import { useBattleStage } from './useBattleStage';
import { useDetailsOf } from './useCardDetails';
import { useImpacts } from './useImpacts';
import { useTurns } from './useTurns';
import { useUnitOrders } from './useUnitOrders';

/**
 * A battlefield's location and who holds it.
 * Who leads is told by the colour of the numbers, and by the arrows that go toward the winning side.
 */
const { field, scale, playerIds } = defineProps<{
  field: BattleField;
  scale: number;
  playerIds: Record<BattleSide, string>;
}>();
/** the tutorial finds the influence of a player with that */
const influenceIdOf = (side: BattleSide) =>
  `influence-${playerIds[side]}-${field.id}_battlefield`;

const { unit } = useBattleStage();
const details = useDetailsOf(
  computed(() =>
    field.locationId
      ? { face: field.location, modifiers: field.locationModifiers }
      : null
  )
);
const leader = computed(() => leaderOf(field));
const standingOf = (side: BattleSide) =>
  leader.value && (leader.value === side ? 'leads' : 'trails');
const mine = computed(() => field.influence.mine);
const theirs = computed(() => field.influence.theirs);

const { orderAt, isAimed } = useUnitOrders();
const { impactOn } = useImpacts();
const id = computed(() => scoreId(field));
const impact = computed(() => impactOn(id.value));
const { scoring } = useTurns();
/** the turn is over: it gives its victory point */
const isWon = computed(() => scoring.value?.fieldId === field.id);
const art = computed(() => assets[field.location.art.sprite].path);
</script>

<template>
  <div
    class="seal"
    :class="[
      leader && `led-by-${leader}`,
      { 'can-score': orderAt(id), 'is-aimed': isAimed(id), 'is-won': isWon }
    ]"
    :style="{ '--s': `${scale * unit}px` }"
    :data-drop="id"
  >
    <span
      :id="influenceIdOf('mine')"
      class="score mine"
      :class="standingOf('mine')"
      :aria-label="`Your influence: ${mine}`"
    >
      <b
        :key="mine"
        class="dual-text"
        :class="{ 'is-gained': impact }"
        :data-text="mine"
      >
        {{ mine }}
      </b>
    </span>
    <i class="arrows before" />
    <button
      :id="field.locationId"
      :key="field.locationId"
      class="medallion"
      :class="{ 'is-gone': !field.locationId }"
      :aria-label="field.location.name"
      @contextmenu.prevent
      v-on="details"
    >
      <img :src="art" alt="" />
      <i v-if="impact" :key="impact.key" class="ring" />
    </button>
    <i class="arrows after" />
    <span
      :id="influenceIdOf('theirs')"
      class="score theirs"
      :class="standingOf('theirs')"
      :aria-label="`Opponent's influence: ${theirs}`"
    >
      <b
        :key="theirs"
        class="dual-text"
        :class="{ 'is-gained': impact }"
        :data-text="theirs"
      >
        {{ theirs }}
      </b>
    </span>
  </div>
</template>

<style scoped lang="postcss">
.seal {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: calc(var(--s) * 6);
}
.medallion {
  position: relative;
  width: calc(var(--s) * 50);
  height: calc(var(--s) * 68);
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  filter: drop-shadow(0 calc(var(--s) * 3) calc(var(--s) * 4) #0d0a11cc);
  transition:
    scale 0.3s var(--spring),
    translate 0.25s var(--ease-2),
    filter 0.2s;
  &:hover {
    scale: 1.08;
  }
  /* the next one is on its way */
  &.is-gone {
    visibility: hidden;
  }
  /* the minion that is dragged can score here */
  .can-score & {
    translate: 0 calc(var(--s) * -7);
    scale: 1.12;
    filter: drop-shadow(0 0 calc(var(--s) * 3) #ffe066)
      drop-shadow(0 0 calc(var(--s) * 11) #ffcf33)
      drop-shadow(0 calc(var(--s) * 9) calc(var(--s) * 6) #0d0a11b3);
  }
  .can-score.is-aimed & {
    scale: 1.3;
    filter: drop-shadow(0 0 calc(var(--s) * 4) #fff3b8)
      drop-shadow(0 0 calc(var(--s) * 18) #ffcf33) brightness(1.15);
  }
  img {
    position: absolute;
    left: 50%;
    top: 50%;
    width: calc(var(--s) * 77);
    translate: -50% -50%;
  }
}

.score {
  position: relative;
  display: grid;
  place-items: center;
  width: calc(var(--s) * 34);
  aspect-ratio: 1;
  font:
    900 calc(var(--s) * 21) / 1 'Lato',
    sans-serif;
  background: url('@/assets/ui/my-score.png') center / 100% 100%;
  image-rendering: pixelated;
  transition:
    scale 0.25s var(--spring),
    opacity 0.25s;
  /* big enough to be read at a glance on a small screen */
  .is-phone & {
    width: calc(var(--s) * 50);
    font-size: calc(var(--s) * 31);
  }
  &.theirs {
    background-image: url('@/assets/ui/opponent-score.png');
  }
  &.leads {
    --top-color: var(--green-2);
    --bottom-color: var(--green-5);
  }
  &.trails {
    --top-color: var(--red-3);
    --bottom-color: var(--red-6);
  }
}

.is-won .score {
  &.leads {
    scale: 1.6;
    z-index: 1;
    filter: drop-shadow(0 0 calc(var(--s) * 4) #fff3b8)
      drop-shadow(0 0 calc(var(--s) * 14) #ffcf33);
  }
  &:not(.leads) {
    opacity: 0.4;
    scale: 0.85;
  }
}
/* the influence that was just gained */
.score b {
  --pixel-scale: var(--s);
  --dual-text-stroke: 4;
  --dual-text-offset-y: 0;
  /* its outline is under it, and above the medal */
  isolation: isolate;
  font-weight: inherit;
  line-height: 1.2;
  &.is-gained {
    animation: gain 0.5s var(--ease-out-3);
  }
}
@keyframes gain {
  30% {
    transform: scale(2);
    filter: brightness(1.6);
  }
}
.ring {
  position: absolute;
  inset: calc(var(--s) * -4);
  border: calc(var(--s) * 4) solid #ffe066;
  border-radius: 50%;
  opacity: 0;
  animation: ring 0.5s var(--ease-out-3);
}
@keyframes ring {
  from {
    opacity: 1;
    transform: scale(0.8);
  }
  to {
    opacity: 0;
    transform: scale(1.9);
  }
}

/* two chevrons that march toward the side that is winning */
.arrows {
  width: calc(var(--s) * 14);
  height: calc(var(--s) * 28);
  opacity: 0;
  background: linear-gradient(#ffe9a8, #ffb84d);
  clip-path: polygon(
    50% 0,
    100% 30%,
    100% 52%,
    50% 22%,
    0 52%,
    0 30%,
    50% 0,
    50% 46%,
    100% 76%,
    100% 98%,
    50% 68%,
    0 98%,
    0 76%,
    50% 46%
  );
}
.led-by-mine,
.led-by-theirs {
  .arrows {
    opacity: 0.95;
    animation: march 1.4s ease-in-out infinite;
  }
}
/* my side is at the bottom */
.led-by-mine {
  --turn: 180deg;
}
.arrows {
  rotate: var(--turn, 0deg);
}
@keyframes march {
  0% {
    transform: translateY(18%);
    opacity: 0.35;
  }
  50% {
    opacity: 1;
  }
  100% {
    transform: translateY(-18%);
    opacity: 0.35;
  }
}
@media (prefers-reduced-motion: reduce) {
  .arrows,
  .ring,
  .score b {
    animation: none !important;
  }
}
</style>
