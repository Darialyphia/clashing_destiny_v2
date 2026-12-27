<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import type { MatchHistoryEntry } from '@game/api';

/** The rating after each matchmaking game. It moves in steps: a game either changes it or doesn't. */
const { games } = defineProps<{
  /** oldest first, only the ones with a rating */
  games: MatchHistoryEntry[];
}>();
/** the game under the pointer, here or in the match history */
const activeId = defineModel<string | null>('activeId', { required: true });

const plot = useTemplateRef('plot');
const { width, height } = useElementSize(plot);

const ratings = computed(() =>
  games.map(({ mmr }) => ({
    before: Math.round(mmr!.before),
    after: Math.round(mmr!.after)
  }))
);
const range = computed(() => {
  const values = ratings.value.flatMap(({ before, after }) => [before, after]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = high - low > 90 ? 50 : 25;
  return {
    min: Math.floor((low - 4) / step) * step,
    max: Math.ceil((high + 4) / step) * step,
    step
  };
});
const ticks = computed(() => {
  const { min, max, step } = range.value;
  const all = Array.from(
    { length: (max - min) / step + 1 },
    (_, index) => min + index * step
  );
  return all.length > 4 ? all.filter((_, index) => index % 2 === 0) : all;
});

const toX = (index: number) => ((index + 0.5) / games.length) * width.value;
const toY = (rating: number) => {
  const { min, max } = range.value;
  return (1 - (rating - min) / (max - min)) * height.value;
};
const line = computed(() => {
  if (!width.value) return '';
  const steps = ratings.value.map(
    ({ after }, index) => `H${toX(index).toFixed(1)}V${toY(after).toFixed(1)}`
  );
  return `M0,${toY(ratings.value[0].before).toFixed(1)}${steps.join('')}H${width.value}`;
});

const active = computed(() => {
  const index = games.findIndex(({ gameId }) => gameId === activeId.value);
  if (index === -1) return null;
  const { before, after } = ratings.value[index];
  return {
    game: games[index],
    after,
    change: after - before,
    left: toX(index),
    top: toY(after),
    /** the tooltip opens towards the middle */
    isPastHalf: index >= games.length / 2
  };
});
const last = computed(() => ratings.value[ratings.value.length - 1].after);

const onMove = (event: PointerEvent) => {
  const { left, width } = plot.value!.getBoundingClientRect();
  const index = Math.floor(((event.clientX - left) / width) * games.length);
  activeId.value =
    games[Math.max(0, Math.min(games.length - 1, index))]?.gameId ?? null;
};
</script>

<template>
  <figure class="mmr-chart">
    <i class="px-frame px-cut" />
    <figcaption>
      MMR over the last {{ games.length }} matchmaking games
    </figcaption>
    <!-- the match history says the same, game by game -->
    <div
      ref="plot"
      class="plot"
      role="img"
      :aria-label="`From ${ratings[0].before} to ${last} MMR`"
      @pointermove="onMove"
      @pointerleave="activeId = null"
    >
      <span
        v-for="tick in ticks"
        :key="tick"
        class="tick"
        :style="{ top: `${toY(tick)}px` }"
      >
        {{ tick.toLocaleString('en') }}
      </span>
      <svg v-if="width" :width :height aria-hidden="true">
        <path :d="`${line}V${height}H0Z`" class="area" />
        <path :d="line" class="line" />
      </svg>
      <i class="dot" :style="{ left: '100%', top: `${toY(last)}px` }" />
      <template v-if="active">
        <i class="crosshair" :style="{ left: `${active.left}px` }" />
        <i
          class="dot"
          :style="{ left: `${active.left}px`, top: `${active.top}px` }"
        />
        <p
          class="tooltip"
          :class="{ 'is-left': active.isPastHalf }"
          :style="{ left: `${active.left}px` }"
        >
          <strong>{{ active.after.toLocaleString('en') }}</strong>
          {{ active.change > 0 ? '+' : '' }}{{ active.change }} against
          {{ active.game.opponent?.username ?? 'an unknown player' }}
        </p>
      </template>
    </div>
  </figure>
</template>

<style scoped lang="postcss">
.mmr-chart {
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 1rem;
  margin: 0;
  padding: 1.1rem 2rem 1.4rem 1.5rem;
}
figcaption {
  text-align: left;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--soft);
}
.plot {
  position: relative;
  flex: 1;
  min-height: 0;
  margin-left: 3.6rem;
}
svg {
  position: absolute;
  inset: 0;
  overflow: visible;
  animation: draw 0.9s 0.35s cubic-bezier(0.3, 0.7, 0.3, 1) backwards;
}
@keyframes draw {
  from {
    clip-path: inset(-1rem 100% -1rem 0);
  }
  to {
    clip-path: inset(-1rem 0 -1rem 0);
  }
}
.line {
  fill: none;
  stroke: #c08f4f;
  stroke-width: 0.16rem;
  stroke-linejoin: miter;
}
.area {
  fill: #c08f4f1f;
}
.tick {
  position: absolute;
  left: -3.6rem;
  right: 0;
  height: 0;
  border-top: 0.06rem solid rgb(from var(--line) r g b / 0.35);
  font-size: 0.95rem;
  line-height: 0;
  font-variant-numeric: tabular-nums;
  color: var(--mute);
  /* the line starts after the number */
  border-image: linear-gradient(
      90deg,
      #0000 3.4rem,
      rgb(from var(--line) r g b / 0.4) 3.4rem
    )
    1;
}
.dot {
  position: absolute;
  width: 0.75rem;
  height: 0.75rem;
  translate: -50% -50%;
  background: var(--gold);
  box-shadow: 0 0 0 0.16rem var(--surface);
}
.crosshair {
  position: absolute;
  top: -0.4rem;
  bottom: 0;
  width: 0.08rem;
  background: var(--mute);
}
.tooltip {
  position: absolute;
  z-index: 1;
  top: -0.6rem;
  margin-left: 0.8rem;
  padding: 0.35rem 0.8rem;
  font-size: 1.05rem;
  white-space: nowrap;
  color: var(--soft);
  background: var(--ink);
  pointer-events: none;
  strong {
    margin-right: 0.3rem;
    font-size: 1.2rem;
    color: var(--bone);
  }
  &.is-left {
    translate: calc(-100% - 1.6rem);
  }
}
</style>
