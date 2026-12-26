<script setup lang="ts">
import { FACTIONS } from '@game/engine/src/card/factions/factions';
import { assets } from '@/assets';
import CardPodium from './CardPodium.vue';
import ChallengeActions from './ChallengeActions.vue';
import GameHistory from './GameHistory.vue';
import MmrChart from './MmrChart.vue';
import { FACTION_LOOKS } from './prototypeCollection';
import {
  findPlayer,
  gamesOf,
  mostPlayedCards,
  statsOf
} from './prototypePlayers';
import { STATUS_LABELS } from './prototypeSocial';
import { usePrototype } from './usePrototype';

/** A player: their rating, the faction they play, and their games when they are a friend. */
const { profileName, trail, goBack, social, openChat, playSound } =
  usePrototype();

// the section is made anew for every player
const player = findPlayer(profileName.value)!;
const games = gamesOf(player);
const stats = statsOf(player);
const relation = computed(() => social.relationWith(player.name));
const friend = computed(() => social.friendNamed(player.name));
const canSeeGames = computed(
  () => relation.value === 'me' || relation.value === 'friend'
);

const winRate =
  stats.winRate === null ? '-' : `${Math.round(stats.winRate * 100)}%`;
const faction = stats.mostPlayedFactionId;
const accent = faction ? FACTION_LOOKS[faction].accent : '#f0d29a';
const playedCards = mostPlayedCards(player);

const CHART_GAMES = 20;
const ratedGames = games
  .filter(({ mmr }) => mmr)
  .slice(0, CHART_GAMES)
  .reverse();
const activeGameId = ref<string | null>(null);

const isRemoving = ref(false);
const remove = () => {
  isRemoving.value = false;
  social.removeFriend(player.name);
  playSound('sfx_ui_particledissolve');
};
</script>

<template>
  <main class="profile" :style="{ '--accent': accent }">
    <section class="hero">
      <header data-in="left">
        <button
          v-if="trail.length"
          class="back"
          aria-label="Back"
          title="Back"
          @click="goBack"
        >
          <span class="i-mdi-arrow-left" />
        </button>
        <img :src="assets[`avatars/${player.avatar}`].path" alt="" />
        <div>
          <h1>{{ player.name }}</h1>
          <p class="rating">
            <strong>{{ player.mmr.toLocaleString('en') }} MMR</strong>
            <span
              v-if="friend"
              :class="{ 'is-offline': friend.status === 'offline' }"
            >
              {{ STATUS_LABELS[friend.status] }}
            </span>
          </p>
        </div>
      </header>

      <div
        v-if="relation !== 'me'"
        class="actions"
        data-in="left"
        style="--i: 1"
      >
        <template v-if="isRemoving">
          <p>Remove {{ player.name }} from your friends?</p>
          <button class="btn is-danger px-cut" @click="remove">Remove</button>
          <button class="btn px-cut" @click="isRemoving = false">Keep</button>
        </template>
        <template v-else-if="relation === 'friend'">
          <ChallengeActions :name="player.name" />
          <button class="btn px-cut" @click="openChat(player.name)">
            <span class="i-mdi-message-text" />
            Message
          </button>
          <button class="btn px-cut" @click="isRemoving = true">
            <span class="i-mdi-account-remove" />
            Remove friend
          </button>
        </template>
        <template v-else-if="relation === 'requesting'">
          <button
            class="btn is-main px-cut"
            @click="social.answerRequest(player.name, true)"
          >
            Accept friend request
          </button>
          <button
            class="btn px-cut"
            @click="social.answerRequest(player.name, false)"
          >
            Decline
          </button>
        </template>
        <button
          v-else
          class="btn is-main px-cut"
          :disabled="relation === 'requested'"
          @click="social.addFriend(player.name)"
        >
          <span class="i-mdi-account-plus" />
          {{
            relation === 'requested' ? 'Friend request sent' : 'Add as a friend'
          }}
        </button>
      </div>

      <dl data-in="left" style="--i: 2">
        <div>
          <dd>{{ stats.gamesPlayed }}</dd>
          <dt>{{ stats.gamesPlayed === 1 ? 'Game' : 'Games' }}</dt>
        </div>
        <div>
          <dd>{{ stats.wins }}</dd>
          <dt>{{ stats.wins === 1 ? 'Win' : 'Wins' }}</dt>
        </div>
        <div>
          <dd>{{ winRate }}</dd>
          <dt>Win rate</dt>
        </div>
        <div v-if="faction">
          <dd class="faction">
            <img
              :src="assets[`ui/faction-crest-${faction.toLowerCase()}`].path"
              alt=""
            />
            {{ FACTIONS[faction].name }}
          </dd>
          <dt>Most played</dt>
        </div>
      </dl>

      <CardPodium
        v-if="playedCards.length"
        :cards="playedCards"
        class="podium"
      />

      <MmrChart
        v-if="canSeeGames && ratedGames.length > 1"
        v-model:active-id="activeGameId"
        :games="ratedGames"
        class="chart"
        data-in
        style="--i: 4"
      />
    </section>

    <GameHistory
      v-if="canSeeGames"
      v-model:active-id="activeGameId"
      :games="games"
      :player-name="player.name"
      class="history"
      data-in="right"
      style="--i: 2"
    />
    <p v-else class="private" data-in="right" style="--i: 2">
      <span class="i-mdi-lock" />
      Only {{ player.name }}’s friends can see their match history.
    </p>
  </main>
</template>

<style scoped lang="postcss">
.hero {
  position: absolute;
  left: 3rem;
  top: 7.5rem;
  bottom: 2.75rem;
  right: 58.5rem;
}
header {
  display: flex;
  align-items: center;
  gap: 1.4rem;
  img {
    width: 7.4rem;
  }
}
.back {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  margin-right: -0.4rem;
  font-size: 2.2rem;
  color: var(--soft);
  transition: translate 0.4s var(--spring);
  &:hover {
    color: white;
    translate: -0.3rem;
  }
}
h1 {
  font-size: 4.2rem;
  text-shadow: 0 0.2rem 1rem var(--ink);
}
.rating {
  display: flex;
  gap: 1.2rem;
  margin-top: 0.4rem;
  font-size: 1.35rem;
  text-shadow: 0 0.12rem 0.5rem var(--ink);
  strong {
    color: var(--gold);
    font-variant-numeric: tabular-nums;
  }
  span {
    color: #7fe3ab;
    &.is-offline {
      color: var(--mute);
    }
  }
}
.actions {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.7rem;
  margin-top: 1.6rem;
  font-size: 1.2rem;
  p {
    margin-right: 0.4rem;
    font-weight: 700;
    text-shadow: 0 0.12rem 0.5rem var(--ink);
  }
}

dl {
  display: grid;
  gap: 1.1rem;
  width: max-content;
  margin-top: 2.4rem;
  text-shadow: 0 0.15rem 0.6rem var(--ink);
}
dd {
  margin: 0;
  font: 700 2.6rem/1 var(--display);
  &.faction {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--accent);
    img {
      height: 2.6rem;
      image-rendering: pixelated;
    }
  }
}
dt {
  font-size: 1.15rem;
  font-weight: 400;
  color: var(--soft);
}

/* right of the stats, above the chart */
.podium {
  position: absolute;
  right: 0;
  bottom: 15.6rem;
  width: 43rem;
}
.chart {
  position: absolute;
  inset: auto 0 0;
  height: 14rem;
}
.history {
  position: absolute;
  right: 3rem;
  top: 7.5rem;
  width: 52rem;
  /* down to Play */
  max-height: calc(100dvh - 7.5rem - 14.5rem);
}
.private {
  position: absolute;
  right: 3rem;
  top: 7.5rem;
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 1rem 1.5rem;
  font-size: 1.25rem;
  background: rgb(from var(--surface) r g b / 0.92);
  span {
    font-size: 1.5rem;
    color: var(--gold);
  }
}

.is-compact {
  .hero {
    top: 6.4rem;
    bottom: 1rem;
    right: 53rem;
  }
  header img {
    width: 5.6rem;
  }
  h1 {
    font-size: 3rem;
  }
  .actions {
    margin-top: 0.8rem;
    gap: 0.5rem;
  }
  dl {
    grid-template-columns: auto auto;
    gap: 0.6rem 1.8rem;
    margin-top: 1rem;
  }
  dd {
    font-size: 1.9rem;
    &.faction img {
      height: 1.9rem;
    }
  }
  .podium {
    bottom: 12.2rem;
    width: 32rem;
  }
  .chart {
    height: 11rem;
  }
  .history {
    top: 6.4rem;
    width: 48rem;
    max-height: calc(100dvh - 6.4rem - 12rem);
  }
  .private {
    top: 6.4rem;
  }
}
</style>
