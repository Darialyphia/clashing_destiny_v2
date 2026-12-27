<script setup lang="ts">
import { useMe } from '@/auth/composables/useMe';
import { useGameInfos } from '../composables/useGameInfos';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import GodlIcon from '@/player/components/GodlIcon.vue';
import {
  useFriends,
  useSendFriendRequest
} from '@/friend/composables/useFriends';
import { usePlayAgain } from '@/matchmaking/composables';
import { GAME_STATUS, GAME_TYPES, type GameId } from '@game/api';
import {
  GAME_OVER_REASONS,
  type GameOverReason
} from '@game/engine/src/game/game.enums';

const homeRoute = useHomeRoute();

const { gameId, hasWon } = defineProps<{
  gameId: GameId;
  // the result the game client saw, shown until the api has the game as finished
  hasWon?: boolean;
}>();

const { data: me } = useMe();
const { data: game } = useGameInfos(computed(() => gameId));
const { data: friends } = useFriends();

// the game is only over for the api once the game server reported it
const finishedGame = computed(() =>
  game.value?.status === GAME_STATUS.FINISHED ? game.value : null
);

const myPlayer = computed(() =>
  finishedGame.value?.players.find(player => player.user.id === me.value?.id)
);
const opponent = computed(() =>
  finishedGame.value?.players.find(player => player.user.id !== me.value?.id)
);

type Outcome = 'victory' | 'defeat' | 'draw';
const outcome = computed<Outcome | null>(() => {
  if (!finishedGame.value) {
    if (hasWon === undefined) return null;
    return hasWon ? 'victory' : 'defeat';
  }
  if (!finishedGame.value.winnerId) return 'draw';
  return finishedGame.value.winnerId === me.value?.id ? 'victory' : 'defeat';
});

const TITLES: Record<Outcome, string> = {
  victory: 'Victory',
  defeat: 'Defeat',
  draw: 'Draw'
};

const REASONS: Record<GameOverReason, Record<Outcome, string>> = {
  [GAME_OVER_REASONS.VICTORY_POINTS]: {
    victory: 'You reached the Victory Point goal.',
    defeat: 'Your opponent reached the Victory Point goal.',
    draw: 'Both players reached the Victory Point goal.'
  },
  [GAME_OVER_REASONS.TURN_LIMIT]: {
    victory: 'You had the most Victory Points after the last turn.',
    defeat: 'Your opponent had the most Victory Points after the last turn.',
    draw: 'Both players were tied on Victory Points after the last turn.'
  },
  [GAME_OVER_REASONS.SURRENDER]: {
    victory: 'Your opponent surrendered.',
    defeat: 'You surrendered.',
    draw: 'The game ended in a surrender.'
  }
};

const reason = computed(() => {
  const endReason = finishedGame.value?.endReason;
  if (!endReason || !outcome.value) return null;
  return REASONS[endReason][outcome.value];
});

const isMatchmakingGame = computed(
  () => finishedGame.value?.type === GAME_TYPES.MATCHMAKING
);

const gold = computed(() => myPlayer.value?.goldRewards ?? null);

const mmr = computed(() => {
  const change = myPlayer.value?.mmr;
  if (!change) return null;
  const before = Math.round(change.before);
  const after = Math.round(change.after);
  return { before, after, delta: after - before };
});

const { mutate: playAgain, isLoading: isJoiningMatchmaking } = usePlayAgain();

const friendRequestSent = ref(false);
const { mutate: sendFriendRequest, isLoading: isSendingFriendRequest } =
  useSendFriendRequest(() => {
    friendRequestSent.value = true;
  });
const canAddFriend = computed(() => {
  if (!opponent.value || !friends.value) return false;
  return !friends.value.some(friend => friend.id === opponent.value!.user.id);
});
</script>

<template>
  <div class="game-over-screen surface">
    <template v-if="outcome">
      <div class="title-wrap" :class="outcome">
        <h2 class="title" :class="outcome">{{ TITLES[outcome] }}</h2>
      </div>
      <p v-if="reason" class="reason">{{ reason }}</p>

      <section v-if="isMatchmakingGame && (gold || mmr)" class="results">
        <div v-if="gold" class="gold">
          <p v-if="gold.dailyCapReached" class="cap-reached">
            You reached today's limit of rewarded games: this game gave no Gold.
          </p>
          <template v-else>
            <div v-if="gold.victory" class="row">
              <span>Victory</span>
              <span class="amount">
                +{{ gold.victory }}
                <GodlIcon />
              </span>
            </div>
            <div class="row">
              <span>Participation</span>
              <span class="amount">
                +{{ gold.participation }}
                <GodlIcon />
              </span>
            </div>
          </template>
        </div>

        <div v-if="mmr" class="row mmr">
          <span>MMR</span>
          <span>
            {{ mmr.before }} → {{ mmr.after }}
            <span :class="mmr.delta >= 0 ? 'gain' : 'loss'">
              ({{ mmr.delta >= 0 ? '+' : '' }}{{ mmr.delta }})
            </span>
          </span>
        </div>
      </section>
    </template>
    <h2 v-else class="title">Game over</h2>

    <footer class="actions">
      <FancyButton
        v-if="isMatchmakingGame"
        text="Play again"
        :is-loading="isJoiningMatchmaking"
        @click="playAgain({ gameId })"
      />
      <FancyButton text="Back to menu" :to="homeRoute" />
      <FancyButton
        v-if="opponent"
        variant="info"
        text="Opponent's profile"
        :to="{ name: 'Profile', params: { slug: opponent.user.slug } }"
      />
      <FancyButton
        v-if="canAddFriend"
        variant="info"
        :text="friendRequestSent ? 'Friend request sent' : 'Add friend'"
        :disabled="friendRequestSent"
        :is-loading="isSendingFriendRequest"
        @click="
          sendFriendRequest({ receiverUsername: opponent!.user.username })
        "
      />
    </footer>
  </div>
</template>

<style scoped lang="postcss">
.game-over-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-4);
  min-width: var(--size-sm);
  padding: var(--size-7);
  color: white;
  text-align: center;
}

.title {
  font-size: var(--font-size-7);
  &.victory {
    color: var(--yellow-4);
  }
  &.defeat {
    color: var(--red-5);
  }
}

/* the outcome slams in: a victory then glints and shines with rays, a defeat sinks in */
.title-wrap {
  position: relative;
  display: grid;
  place-items: center;
  isolation: isolate;

  .title {
    animation: title-slam 0.6s var(--ease-out-3) both;
  }

  &.victory {
    .title {
      background: linear-gradient(
          110deg,
          var(--yellow-4) 40%,
          white 50%,
          var(--yellow-4) 60%
        )
        no-repeat;
      background-size: 300% 100%;
      background-position: 100% 0;
      background-clip: text;
      color: transparent;
      filter: drop-shadow(0 0 12px hsl(45 100% 55% / 0.6));
      animation:
        title-slam 0.6s var(--ease-out-3) both,
        title-glint 1.2s 0.5s ease-in-out both;
    }

    &::before {
      content: '';
      position: absolute;
      z-index: -1;
      /* a wide, flat fan: it stays behind the title, off the text around it */
      width: 360px;
      height: 120px;
      background: repeating-conic-gradient(
        from var(--game-over-rays-angle),
        hsl(45 100% 60% / 0.4) 0deg 8deg,
        transparent 8deg 24deg
      );
      mask: radial-gradient(closest-side, black 30%, transparent);
      animation:
        rays-appear 0.8s 0.35s var(--ease-out-3) both,
        rays-spin 24s linear infinite;
      pointer-events: none;
    }
  }

  &.defeat .title {
    animation: title-sink 0.9s var(--ease-out-3) both;
    filter: drop-shadow(0 4px 10px black);
  }

  @media (prefers-reduced-motion: reduce) {
    .title,
    &.victory .title,
    &.defeat .title {
      animation: title-fade 0.4s ease both;
    }
    &.victory::before {
      animation: rays-appear 0.4s ease both;
    }
  }
}

@keyframes title-slam {
  0% {
    opacity: 0;
    scale: 2.6;
    letter-spacing: 0.4em;
  }
  60% {
    opacity: 1;
    scale: 0.94;
    letter-spacing: 0.02em;
  }
  100% {
    scale: 1;
    letter-spacing: normal;
  }
}

@keyframes title-glint {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: 0% 0;
  }
}

@keyframes title-sink {
  from {
    opacity: 0;
    translate: 0 -24px;
    letter-spacing: 0.3em;
  }
  to {
    opacity: 1;
    translate: 0 0;
    letter-spacing: normal;
  }
}

@keyframes title-fade {
  from {
    opacity: 0;
  }
}

@keyframes rays-appear {
  from {
    opacity: 0;
    scale: 0.3;
  }
}

/* the rays turn inside the fan, which keeps its shape */
@property --game-over-rays-angle {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@keyframes rays-spin {
  to {
    --game-over-rays-angle: 360deg;
  }
}

.reason {
  font-size: var(--font-size-3);
  text-wrap: balance;
}

.results {
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
  width: 100%;
  font-size: var(--font-size-3);
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--size-4);
}

.amount {
  --pixel-scale: 0.75;
  display: flex;
  align-items: center;
  gap: var(--size-1);
}

.cap-reached {
  text-wrap: balance;
}

.gain {
  color: var(--green-4);
}

.loss {
  color: var(--red-5);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--size-4);
  margin-top: var(--size-2);
}
</style>
