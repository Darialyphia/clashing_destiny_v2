<script setup lang="ts">
import { GAME_RESULTS } from '@game/api';
import { assets } from '@/assets';
import { useDayjs } from '@/shared/composables/useDayjs';
import {
  GAME_TYPE_LABELS,
  MATCH_HISTORY_PAGE_SIZE
} from '@/profile/composables/useProfile';
import type { Game } from './prototypePlayers';
import { BUSY_REASON } from './prototypeSocial';
import { usePrototype } from './usePrototype';

const { games, playerName } = defineProps<{
  games: Game[];
  playerName: string;
}>();
/** the game under the pointer, here or on the chart */
const activeId = defineModel<string | null>('activeId', { required: true });

const { openProfile, watchGame, isBusy } = usePrototype();
const dayjs = useDayjs();

const shownCount = ref(MATCH_HISTORY_PAGE_SIZE);
const shown = computed(() => games.slice(0, shownCount.value));

const RESULTS = {
  [GAME_RESULTS.VICTORY]: 'Victory',
  [GAME_RESULTS.DEFEAT]: 'Defeat',
  [GAME_RESULTS.DRAW]: 'Draw'
};
const crestOf = (factionId: string) =>
  assets[`ui/faction-crest-${factionId.toLowerCase()}`].path;
const changeOf = ({ mmr }: Game) => {
  if (!mmr) return null;
  const change = mmr.after - mmr.before;
  return { text: `${change > 0 ? '+' : ''}${change}`, isGain: change > 0 };
};
const watchReplay = (game: Game) =>
  watchGame(playerName, game.opponent.name, [
    game.factionId,
    game.opponent.factionId
  ]);
</script>

<template>
  <section class="game-history" aria-labelledby="history-title">
    <i class="px-frame px-cut" />
    <h2 id="history-title">Match history</h2>
    <p v-if="!games.length" class="empty">No games played yet.</p>
    <ol v-else class="scroll">
      <li
        v-for="game in shown"
        :key="game.id"
        :class="[`is-${game.result}`, { 'is-active': activeId === game.id }]"
        @pointerenter="activeId = game.id"
        @pointerleave="activeId = null"
      >
        <strong class="result">{{ RESULTS[game.result] }}</strong>
        <span class="crests">
          <img
            :src="crestOf(game.factionId)"
            :alt="game.factionId.toLowerCase()"
          />
          vs
          <img
            :src="crestOf(game.opponent.factionId)"
            :alt="game.opponent.factionId.toLowerCase()"
          />
        </span>
        <span class="about">
          <span v-if="game.opponent.isDeleted" class="deleted">
            {{ game.opponent.name }}
          </span>
          <button
            v-else
            class="opponent"
            title="See the profile"
            @click="openProfile(game.opponent.name)"
          >
            {{ game.opponent.name }}
          </button>
          <small :title="dayjs(game.finishedAt).format('LLL')">
            {{ GAME_TYPE_LABELS[game.type] }},
            {{ dayjs(game.finishedAt).fromNow() }}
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
        <button
          v-if="game.hasReplay"
          class="replay"
          :aria-label="`Watch the replay against ${game.opponent.name}`"
          :title="isBusy ? BUSY_REASON : 'Watch the replay'"
          :disabled="isBusy"
          @click="watchReplay(game)"
        >
          <span class="i-mdi-play-circle" />
        </button>
      </li>
      <li v-if="shownCount < games.length" class="more">
        <button
          class="btn px-cut"
          @click="shownCount += MATCH_HISTORY_PAGE_SIZE"
        >
          Show older games
        </button>
      </li>
    </ol>
  </section>
</template>

<style scoped lang="postcss">
.game-history {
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
</style>
