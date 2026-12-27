<script setup lang="ts">
import { GAME_RESULTS, type MatchHistoryEntry } from '@game/api';
import { assets } from '@/assets';
import { useDayjs } from '@/shared/composables/useDayjs';
import {
  GAME_TYPE_LABELS,
  useMatchHistory
} from '@/profile/composables/useProfile';
import MmrChart from './MmrChart.vue';

/** The games of a player and how they moved their rating: only for their friends and themselves. */
const { slug } = defineProps<{ slug: string }>();

const {
  data: games,
  error,
  isDone,
  isLoading,
  isLoadingMore,
  loadMore
} = useMatchHistory(() => slug);
const dayjs = useDayjs();

/** the game under the pointer, in the list or on the chart */
const activeId = ref<string | null>(null);
const CHART_GAMES = 20;
const ratedGames = computed(() =>
  games.value
    .filter(({ mmr }) => mmr)
    .slice(0, CHART_GAMES)
    .reverse()
);

const RESULTS = {
  [GAME_RESULTS.VICTORY]: 'Victory',
  [GAME_RESULTS.DEFEAT]: 'Defeat',
  [GAME_RESULTS.DRAW]: 'Draw'
};
const crestOf = (factionId: string) =>
  assets[`ui/faction-crest-${factionId.toLowerCase()}`].path;
const describe = ({ type, finishedAt }: MatchHistoryEntry) => {
  const date = dayjs(finishedAt).fromNow();
  return type ? `${GAME_TYPE_LABELS[type]}, ${date}` : date;
};
const changeOf = ({ mmr }: MatchHistoryEntry) => {
  if (!mmr) return null;
  const change = Math.round(mmr.after) - Math.round(mmr.before);
  return { text: `${change > 0 ? '+' : ''}${change}`, isGain: change > 0 };
};
</script>

<template>
  <MmrChart
    v-if="ratedGames.length > 1"
    v-model:active-id="activeId"
    :games="ratedGames"
    class="chart"
    data-in
    style="--i: 4"
  />

  <section
    class="game-history"
    aria-labelledby="history-title"
    data-in="right"
    style="--i: 2"
  >
    <i class="px-frame px-cut" />
    <h2 id="history-title">Match history</h2>
    <p v-if="error" class="empty">
      The games couldn’t be loaded. Try again in a moment.
    </p>
    <p v-else-if="isLoading" class="empty">Loading…</p>
    <p v-else-if="!games.length" class="empty">No games played yet.</p>
    <ol v-else class="scroll">
      <li
        v-for="game in games"
        :key="game.gameId"
        :class="[
          `is-${game.result}`,
          { 'is-active': activeId === game.gameId }
        ]"
        @pointerenter="activeId = game.gameId"
        @pointerleave="activeId = null"
      >
        <strong class="result">{{ RESULTS[game.result] }}</strong>
        <!-- the oldest games didn't record the factions -->
        <span class="crests">
          <template v-if="game.factionId && game.opponent?.factionId">
            <img
              :src="crestOf(game.factionId)"
              :alt="game.factionId.toLowerCase()"
            />
            vs
            <img
              :src="crestOf(game.opponent.factionId)"
              :alt="game.opponent.factionId.toLowerCase()"
            />
          </template>
        </span>
        <span class="about">
          <RouterLink
            v-if="game.opponent?.slug"
            class="opponent"
            title="See the profile"
            :to="{
              name: 'ClientV2Profile',
              params: { slug: game.opponent.slug }
            }"
          >
            {{ game.opponent.username }}
          </RouterLink>
          <span v-else class="deleted">
            {{ game.opponent?.username ?? 'Unknown player' }}
          </span>
          <small :title="dayjs(game.finishedAt).format('LLL')">
            {{ describe(game) }}
          </small>
        </span>
        <span
          v-if="changeOf(game)"
          class="change"
          :class="{ 'is-gain': changeOf(game)!.isGain }"
          title="MMR"
        >
          {{ changeOf(game)!.text }}
        </span>
        <RouterLink
          v-if="game.replayId"
          class="replay"
          :aria-label="`Watch the replay against ${game.opponent?.username ?? 'an unknown player'}`"
          title="Watch the replay"
          :to="{ name: 'Replay', params: { id: game.gameId } }"
        >
          <span class="i-mdi-play-circle" />
        </RouterLink>
      </li>
      <li v-if="!isDone" class="more">
        <button
          class="btn px-cut"
          :disabled="isLoadingMore"
          @click="loadMore()"
        >
          Show older games
        </button>
      </li>
    </ol>
  </section>
</template>

<style scoped lang="postcss">
/* under the player, left of the games */
.chart {
  position: absolute;
  left: 3rem;
  right: 58.5rem;
  bottom: 2.75rem;
  height: 14rem;
}
.game-history {
  position: absolute;
  right: 3rem;
  top: 7.5rem;
  width: 52rem;
  /* down to Play */
  max-height: calc(100dvh - 7.5rem - 14.5rem);
  isolation: isolate;
  display: flex;
  flex-direction: column;
}
h2 {
  padding: 1.4rem 1.8rem 0.9rem;
  font-size: 2.1rem;
}
.empty {
  padding: 0 1.8rem 1.6rem;
  font-size: 1.2rem;
  color: var(--soft);
}
ol {
  min-height: 0;
  margin: 0 0.4rem 0.5rem;
  padding: 0;
  list-style: none;
}
li:not(.more) {
  display: grid;
  grid-template-columns: 6.6rem 8.6rem 1fr auto 2.8rem;
  align-items: center;
  gap: 1rem;
  height: 4.7rem;
  padding-inline: 1.4rem 1rem;
  border-top: 0.06rem solid rgb(from var(--line) r g b / 0.3);
  &.is-active {
    background: #ffffff12;
  }
}
.result {
  font: 700 1.6rem/1 var(--display);
  color: var(--soft);
  .is-victory & {
    color: #7debb0;
  }
  .is-defeat & {
    color: #ff9aa3;
  }
}
.crests {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1rem;
  color: var(--mute);
  img {
    height: 2.7rem;
    image-rendering: pixelated;
  }
}
.about {
  min-width: 0;
  small {
    display: block;
    overflow: hidden;
    font-size: 1.05rem;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--mute);
  }
}
.opponent,
.deleted {
  padding: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.3;
}
.opponent:hover {
  color: var(--cyan);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}
.deleted {
  color: var(--mute);
}
.change {
  font-size: 1.35rem;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  color: #ff9aa3;
  &.is-gain {
    color: #7debb0;
  }
}
.replay {
  grid-column: 5;
  display: grid;
  place-items: center;
  height: 2.8rem;
  font-size: 2rem;
  color: var(--soft);
  transition: scale 0.4s var(--spring);
  &:not(:disabled):hover {
    color: var(--cyan);
    scale: 1.2;
  }
  &:disabled {
    opacity: 0.4;
  }
}
.more {
  display: grid;
  place-items: center;
  padding: 1rem;
  font-size: 1.1rem;
}

.is-compact {
  .chart {
    right: 53rem;
    bottom: 1rem;
    height: 11rem;
  }
  .game-history {
    top: 6.4rem;
    width: 48rem;
    max-height: calc(100dvh - 6.4rem - 12rem);
  }
}
</style>
