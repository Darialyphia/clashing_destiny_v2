<script setup lang="ts">
import FactionIcon from '@/card/components/FactionIcon.vue';
import UiButton from '@/ui/components/UiButton.vue';
import { useDayjs } from '@/shared/composables/useDayjs';
import { GAME_RESULTS, type GameResult, type MatchHistoryEntry } from '@game/api';
import { GAME_TYPE_LABELS, useMatchHistory } from '../composables/useProfile';

const { slug } = defineProps<{ slug: string }>();

const { data: games, isDone, isLoading, isLoadingMore, loadMore } =
  useMatchHistory(() => slug);

const dayjs = useDayjs();

const RESULT_LABELS: Record<GameResult, string> = {
  [GAME_RESULTS.VICTORY]: 'Victory',
  [GAME_RESULTS.DEFEAT]: 'Defeat',
  [GAME_RESULTS.DRAW]: 'Draw'
};

const mmrDelta = (game: MatchHistoryEntry) => {
  if (!game.mmr) return null;
  return Math.round(game.mmr.after) - Math.round(game.mmr.before);
};
</script>

<template>
  <section class="match-history surface">
    <h2>Match history</h2>

    <p v-if="isLoading" class="state">Loading games...</p>
    <p v-else-if="games.length === 0" class="state">No games played yet.</p>

    <template v-else>
      <table>
        <thead>
          <tr>
            <th>Result</th>
            <th>Deck</th>
            <th>Opponent</th>
            <th>Game type</th>
            <th>MMR</th>
            <th>Date</th>
            <th>Replay</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="game in games" :key="game.gameId">
            <td class="result" :class="game.result">
              {{ RESULT_LABELS[game.result] }}
            </td>
            <td>
              <FactionIcon v-if="game.factionId" :faction-id="game.factionId" />
              <span v-else class="unknown">-</span>
            </td>
            <td>
              <div v-if="game.opponent" class="opponent">
                <FactionIcon
                  v-if="game.opponent.factionId"
                  :faction-id="game.opponent.factionId"
                />
                <RouterLink
                  v-if="game.opponent.slug"
                  :to="{ name: 'Profile', params: { slug: game.opponent.slug } }"
                  class="profile-link"
                >
                  {{ game.opponent.username }}
                </RouterLink>
                <span v-else class="unknown">{{ game.opponent.username }}</span>
              </div>
              <span v-else class="unknown">Unknown player</span>
            </td>
            <td>{{ game.type ? GAME_TYPE_LABELS[game.type] : '-' }}</td>
            <td>
              <span
                v-if="mmrDelta(game) !== null"
                :class="mmrDelta(game)! >= 0 ? 'gain' : 'loss'"
              >
                {{ mmrDelta(game)! >= 0 ? '+' : '' }}{{ mmrDelta(game) }}
              </span>
              <span v-else class="unknown">-</span>
            </td>
            <td :title="dayjs(game.finishedAt).format('LLL')">
              {{ dayjs(game.finishedAt).fromNow() }}
            </td>
            <td>
              <RouterLink
                v-if="game.replayId"
                :to="{ name: 'Replay', params: { id: game.gameId } }"
                class="replay-link"
              >
                <span class="i-mdi-play-circle" aria-hidden="true" />
                Watch
              </RouterLink>
              <span v-else class="unknown">-</span>
            </td>
          </tr>
        </tbody>
      </table>

      <UiButton
        v-if="!isDone"
        class="ghost-button load-more"
        :is-loading="isLoadingMore"
        @click="loadMore()"
      >
        Load more
      </UiButton>
    </template>
  </section>
</template>

<style scoped lang="postcss">
.match-history {
  --pixel-scale: 1;
  align-self: start;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  min-height: 0;
  overflow-y: auto;
}

h2 {
  font-size: var(--font-size-4);
  font-weight: var(--font-weight-6);
}

table {
  width: 100%;
  border-collapse: collapse;
}

th {
  text-align: left;
  font-weight: var(--font-weight-5);
  color: var(--text-2);
  padding: var(--size-2);
  border-bottom: solid var(--border-size-1) var(--border-dimmed);
}

td {
  padding: var(--size-2);
  vertical-align: middle;
}

tbody tr:nth-child(even) {
  background: hsl(var(--color-primary-hsl) / 0.05);
}

.result {
  font-weight: var(--font-weight-6);
  &.victory {
    color: var(--yellow-4);
  }
  &.defeat {
    color: var(--red-5);
  }
}

.opponent {
  display: flex;
  align-items: center;
  gap: var(--size-2);
}

.profile-link:hover {
  color: var(--primary);
  text-decoration: underline;
}

.replay-link {
  display: inline-flex;
  align-items: center;
  gap: var(--size-1);
  &:hover {
    color: var(--primary);
    text-decoration: underline;
  }
}

.unknown {
  color: var(--text-2);
}

.gain {
  color: var(--green-4);
}

.loss {
  color: var(--red-5);
}

.state {
  color: var(--text-2);
}

.load-more {
  align-self: center;
}
</style>
