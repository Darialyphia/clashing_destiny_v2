<script setup lang="ts">
import { useMe } from '@/auth/composables/useMe';
import { useGameInfos } from '../composables/useGameInfos';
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
      <h2 class="title" :class="outcome">{{ TITLES[outcome] }}</h2>
      <p v-if="reason" class="reason">{{ reason }}</p>

      <section v-if="isMatchmakingGame && (gold || mmr)" class="results">
        <div v-if="gold" class="gold">
          <p v-if="gold.dailyCapReached" class="cap-reached">
            You reached today's limit of rewarded games: this game gave no
            Gold.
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
      <FancyButton text="Back to menu" :to="{ name: 'ClientHome' }" />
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
        @click="sendFriendRequest({ receiverUsername: opponent!.user.username })"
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
