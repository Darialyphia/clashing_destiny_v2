<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import { useTweenedNumber } from '@/shared/composables/useTweenedNumber';
import type { Game } from '../prototypePlayers';

/** The new rating, and the step it makes after the last games. */
const { mmr, games } = defineProps<{
  mmr: { before: number; after: number };
  /** matchmaking only, oldest first: the last one is the game that was just played */
  games: Game[];
}>();

const ROLL_MS = 900;
const shown = ref(mmr.before);
const { value } = useTweenedNumber(() => shown.value, ROLL_MS);
let timeout: ReturnType<typeof setTimeout>;
onMounted(() => {
  timeout = setTimeout(() => {
    shown.value = mmr.after;
  }, 350);
});
onBeforeUnmount(() => clearTimeout(timeout));

const signed = (change: number) =>
  change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '±0';
const change = computed(() => mmr.after - mmr.before);
const tone = computed(() =>
  change.value > 0 ? 'gain' : change.value < 0 ? 'loss' : 'same'
);

const plot = useTemplateRef('plot');
const { width, height } = useElementSize(plot);
const ratings = computed(() => games.map(game => game.mmr!));
const toX = (index: number) => ((index + 0.5) / games.length) * width.value;
const toY = (rating: number) => {
  const all = ratings.value.flatMap(({ before, after }) => [before, after]);
  const low = Math.min(...all);
  const high = Math.max(...all);
  // room for the line itself
  return 4 + (1 - (rating - low) / (high - low || 1)) * (height.value - 8);
};
const past = computed(() => {
  const steps = ratings.value
    .slice(0, -1)
    .map(({ after }, index) => `H${toX(index)}V${toY(after)}`);
  return `M0 ${toY(ratings.value[0].before)}${steps.join('')}H${toX(games.length - 1)}`;
});
const latest = computed(
  () =>
    `M${toX(games.length - 1)} ${toY(mmr.before)}V${toY(mmr.after)}H${width.value}`
);
</script>

<template>
  <section class="rating" :class="`is-${tone}`">
    <h2>MMR</h2>
    <p class="now">
      <strong>{{ value.toLocaleString('en') }}</strong>
      <span class="change">{{ signed(change) }}</span>
    </p>
    <div
      ref="plot"
      class="plot"
      role="img"
      :aria-label="`${games.length} last matchmaking games: from ${ratings[0].before} to ${mmr.after} MMR`"
    >
      <svg v-if="width" :width :height aria-hidden="true">
        <path :d="past" class="past" />
        <path :d="latest" class="latest" pathLength="1" />
      </svg>
      <i
        v-if="width"
        class="dot"
        :style="{ left: '100%', top: `${toY(mmr.after)}px` }"
      />
      <span v-for="game in games" :key="game.id" class="game">
        <small>
          {{ signed(game.mmr!.after - game.mmr!.before) }} against
          {{ game.opponent.name }}
        </small>
      </span>
    </div>
    <small class="legend">
      {{
        change
          ? `Last ${games.length} matchmaking games`
          : 'A draw doesn’t change your MMR'
      }}
    </small>
  </section>
</template>

<style scoped lang="postcss">
.rating {
  --tone: var(--soft);
  display: grid;
  grid-template: auto 1fr auto / auto 1fr;
  column-gap: 2rem;
  &.is-gain {
    --tone: #7debb0;
  }
  &.is-loss {
    --tone: #ff9aa3;
  }
}
h2 {
  grid-column: 1;
  font-size: 1.6rem;
  color: var(--soft);
}
.now {
  grid-area: 2 / 1;
  margin: 0;
  strong {
    display: block;
    font: 900 4.4rem/1 var(--display);
    font-variant-numeric: tabular-nums;
  }
}
.change {
  display: inline-block;
  font-size: 1.9rem;
  font-weight: 900;
  line-height: 1.1;
  color: var(--tone);
  animation: pop 0.5s 0.35s var(--spring) backwards;
}
@keyframes pop {
  from {
    opacity: 0;
    scale: 2.4;
  }
}
.plot {
  position: relative;
  grid-area: 1 / 2 / 3;
  display: flex;
  min-height: 0;
  margin-right: 0.6rem;
}
svg {
  position: absolute;
  inset: 0;
  max-width: none;
  overflow: visible;
}
path {
  fill: none;
  stroke-width: 0.2rem;
}
.past {
  stroke: var(--mute);
}
.latest {
  stroke: var(--tone);
  stroke-width: 0.3rem;
  stroke-dasharray: 1;
  animation: draw 0.7s 0.45s cubic-bezier(0.4, 0, 0.3, 1) backwards;
}
@keyframes draw {
  from {
    stroke-dashoffset: 1;
  }
}
.dot {
  position: absolute;
  width: 0.75rem;
  aspect-ratio: 1;
  translate: -50% -50%;
  background: var(--tone);
  box-shadow: 0 0 0 0.19rem var(--surface);
  animation: pop 0.4s 1.05s var(--spring) backwards;
}
.game {
  position: relative;
  flex: 1;
  small {
    position: absolute;
    z-index: 1;
    left: 50%;
    bottom: calc(100% + 0.4rem);
    translate: -50%;
    padding: 0.4rem 0.9rem;
    font-size: 1.1rem;
    white-space: nowrap;
    background: var(--ink);
    opacity: 0;
    pointer-events: none;
  }
  &:hover {
    background: rgb(from var(--bone) r g b / 0.08);
    small {
      opacity: 1;
    }
  }
}
.legend {
  grid-area: 3 / 2;
  margin-top: 0.5rem;
  font-size: 1.1rem;
  color: var(--mute);
}

.is-compact {
  .now strong {
    font-size: 3.8rem;
  }
  .legend {
    font-size: 1.25rem;
  }
}
</style>
