<script setup lang="ts">
import { defaultConfig } from '@game/engine/src/config';
import starEmpty from '@/assets/ui/score-empty.png';
import star from '@/assets/ui/score.png';
import { SIDES, type Side } from './fighters';
import type { Point } from './outcome';

/** Who won what, and when: both sides race towards the middle, a star for each Victory Point. */
const { players, points, caption, winner, isDecisive } = defineProps<{
  players: { name: string; accent: string }[];
  /** the ones that were already told, null when nobody knows them */
  points: Point[] | null;
  caption?: string;
  /** undefined until it is known, null for a draw */
  winner?: Side | null;
  /** the last point of the winner ended the game */
  isDecisive: boolean;
}>();

const GOAL = defaultConfig.VICTORY_POINTS_TO_WIN;

const pointsOf = (side: Side) =>
  (points ?? []).filter(point => point.side === side);
const isLast = (side: Side, n: number) =>
  isDecisive && winner === side && n === Math.min(GOAL, pointsOf(side).length);
</script>

<template>
  <header class="score-track">
    <section
      v-for="side in SIDES"
      :key="side"
      class="player"
      :class="[
        side ? 'is-right' : 'is-left',
        {
          'is-beaten':
            winner !== undefined && winner !== null && winner !== side
        }
      ]"
      :style="{ '--accent': players[side].accent }"
    >
      <div class="who">
        <strong>{{ players[side].name }}</strong>
        <slot v-if="side === 1" name="opponent" />
      </div>
      <ol v-if="points" :aria-label="`${pointsOf(side).length} Victory Points`">
        <li v-for="n in GOAL" :key="n">
          <img :src="starEmpty" alt="" />
          <template v-if="pointsOf(side)[n - 1]">
            <img
              :src="star"
              alt=""
              class="full"
              :class="{ 'is-last': isLast(side, n) }"
            />
            <small
              v-if="pointsOf(side)[n - 1].turn"
              :aria-label="`Won on turn ${pointsOf(side)[n - 1].turn}`"
            >
              T{{ pointsOf(side)[n - 1].turn }}
            </small>
          </template>
        </li>
      </ol>
    </section>
    <p v-if="points" class="score">
      <span class="numbers">
        <b
          v-for="side in SIDES"
          :key="`${side}-${pointsOf(side).length}`"
          :class="[`of-${side}`, { 'is-best': winner === side }]"
        >
          {{ pointsOf(side).length }}
        </b>
        <i>–</i>
      </span>
      <span class="caption">{{ caption }}</span>
    </p>
  </header>
</template>

<style scoped lang="postcss">
.score-track {
  display: grid;
  grid-template: auto / 1fr 17rem 1fr;
  align-items: center;
  padding: 1.6rem 0 2.6rem;
  background: linear-gradient(rgb(from var(--ink) r g b / 0.85), transparent);
}
.player {
  grid-row: 1;
  display: grid;
  gap: 0.5rem;
  transition: opacity 0.4s;
  &.is-left {
    grid-column: 1;
    justify-items: end;
    animation: v2-in 0.6s var(--spring) backwards;
    --from: -24rem 0;
  }
  &.is-right {
    grid-column: 3;
    justify-items: start;
    animation: v2-in 0.6s var(--spring) backwards;
    --from: 24rem 0;
  }
  &.is-beaten ol {
    filter: saturate(0.35) brightness(0.7);
  }
}
.who {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-height: 2.4rem;
  strong {
    font: 800 2.1rem/1 var(--display);
    color: color-mix(in srgb, var(--accent) 55%, white);
    text-shadow: 0 0.16rem 0 var(--ink);
  }
}
ol {
  display: flex;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
  .is-right & {
    flex-direction: row-reverse;
  }
}
li {
  position: relative;
  width: 3.375rem;
  height: 4.7rem;
}
img {
  position: absolute;
  top: 0;
  left: 0;
  width: 3.375rem;
  height: 3.25rem;
  max-width: none;
  image-rendering: pixelated;
}
.full {
  animation: win 0.34s cubic-bezier(0.2, 1.3, 0.4, 1);
  &.is-last {
    animation: win-last 0.6s cubic-bezier(0.2, 1.3, 0.4, 1);
  }
}
@keyframes win {
  from {
    scale: 2.3;
    filter: brightness(3);
  }
}
@keyframes win-last {
  from {
    scale: 5;
    rotate: -120deg;
    filter: brightness(4);
  }
}
small {
  position: absolute;
  inset: auto 0 0;
  text-align: center;
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1;
  color: var(--soft);
}

.score {
  grid-area: 1 / 2;
  display: grid;
  justify-items: center;
  gap: 0.3rem;
  margin: 0;
  animation: v2-in 0.6s var(--spring) backwards;
  --from: 0 -10rem;
}
.numbers {
  display: grid;
  grid-template-columns: 1fr 1.4rem 1fr;
  align-items: center;
  width: 100%;
  font: 900 5.6rem/0.85 var(--display);
  text-align: center;
  i {
    grid-area: 1 / 2;
    font-style: normal;
    font-size: 3rem;
    color: var(--mute);
  }
  b {
    font-weight: inherit;
    text-shadow: 0 0.3rem 0 var(--ink);
    animation: tick 0.28s var(--spring);
    &.of-0 {
      grid-area: 1 / 1;
    }
    &.of-1 {
      grid-area: 1 / 3;
    }
    &.is-best {
      color: #ffd36b;
    }
  }
}
@keyframes tick {
  from {
    scale: 1.45;
  }
}
.caption {
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--soft);
}

.is-compact {
  .score-track {
    grid-template-columns: 1fr 15rem 1fr;
    padding: 0.8rem 0 1.4rem;
  }
  .player {
    gap: 0.2rem;
  }
  .numbers {
    font-size: 4.6rem;
  }
  .caption,
  small {
    font-size: 1.25rem;
  }
}
</style>
