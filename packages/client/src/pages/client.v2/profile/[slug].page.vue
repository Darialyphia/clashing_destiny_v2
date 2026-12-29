<script setup lang="ts">
import { FACTIONS } from '@game/engine/src/card/factions/factions';
import { assets } from '@/assets';
import { useMe } from '@/auth/composables/useMe';
import { avatarOf } from '@/client-v2/avatars';
import ChallengeActions from '@/client-v2/components/ChallengeActions.vue';
import { useDrawers } from '@/client-v2/composables/useDrawers';
import { describeStatus } from '@/client-v2/composables/useFriendChallenge';
import { useStage } from '@/client-v2/composables/useStage';
import { FACTION_LOOKS } from '@/client-v2/faction-looks';
import {
  useAcceptFriendRequest,
  useBlockedPlayers,
  useBlockPlayer,
  useDeclineFriendRequest,
  useFriends,
  usePendingFriendRequests,
  useRemoveFriend,
  useSendFriendRequest,
  useUnblockPlayer
} from '@/friend/composables/useFriends';
import { useProfile } from '@/profile/composables/useProfile';
import ProfileGames from './ProfileGames.vue';

/** A player: their rating, the faction they play, and their games when they are a friend. */
definePage({
  name: 'ClientV2Profile'
});

const route = useRoute<'ClientV2Profile'>();
// the shell makes the page anew for every player
const { slug } = route.params;
const { data: profile, error } = useProfile(slug);
const { data: me } = useMe();
const { playSound } = useStage();
const { openChat } = useDrawers();

const stats = computed(() => profile.value?.stats);
const winRate = computed(() => {
  const rate = stats.value?.winRate;
  return rate === null || rate === undefined
    ? '-'
    : `${Math.round(rate * 100)}%`;
});
const faction = computed(() => stats.value?.mostPlayedFactionId ?? null);
const accent = computed(() =>
  faction.value ? FACTION_LOOKS[faction.value].accent : '#f0d29a'
);

// --- what they are to the player
const { data: friends } = useFriends();
const { data: requests } = usePendingFriendRequests();
const friend = computed(() =>
  friends.value?.find(({ id }) => id === profile.value?.id)
);
const request = computed(() =>
  requests.value?.find(({ sender }) => sender.id === profile.value?.id)
);
const { data: blockedPlayers } = useBlockedPlayers();
const relation = computed(() => {
  if (!profile.value || !me.value) return null;
  if (!friends.value || !blockedPlayers.value) return null;
  if (profile.value.id === me.value.id) return 'me';
  if (blockedPlayers.value.some(({ id }) => id === profile.value?.id)) {
    return 'blocked';
  }
  if (friend.value) return 'friend';
  return request.value ? 'requesting' : 'stranger';
});

// the server doesn't tell which requests are waiting for an answer
const isRequested = ref(false);
const { mutate: sendRequest, isLoading: isSending } = useSendFriendRequest(
  () => {
    isRequested.value = true;
  }
);
const { mutate: accept, isLoading: isAccepting } = useAcceptFriendRequest();
const { mutate: decline, isLoading: isDeclining } = useDeclineFriendRequest();
const isAnswering = computed(() => isAccepting.value || isDeclining.value);

/** what the player is asked to confirm */
const asking = ref<'remove' | 'block' | null>(null);
const { mutate: removeFriend, isLoading: isRemoving } = useRemoveFriend();
const remove = async () => {
  if (!(await removeFriend({ friendId: friend.value!.id }))) return;
  asking.value = null;
  playSound('sfx_ui_particledissolve');
};

const { mutate: blockPlayer, isLoading: isBlocking } = useBlockPlayer();
const block = async () => {
  if (!(await blockPlayer({ userId: profile.value!.id }))) return;
  asking.value = null;
  isRequested.value = false;
  playSound('sfx_ui_particledissolve');
};
const { mutate: unblockPlayer, isLoading: isUnblocking } = useUnblockPlayer();

const router = useRouter();
/** undefined when the client was opened on this page */
const previousPage = window.history.state?.back;
</script>

<template>
  <main class="profile" :style="{ '--accent': accent }">
    <div v-if="error" class="missing" data-in>
      <h1>Player not found</h1>
      <p>They may have changed their name or deleted their account.</p>
      <RouterLink class="btn is-main px-cut" :to="{ name: 'ClientV2Home' }">
        Home
      </RouterLink>
    </div>
    <p v-else-if="!profile" class="missing">Loading…</p>

    <template v-else>
      <section class="hero">
        <header data-in="left">
          <button
            v-if="previousPage"
            class="back"
            aria-label="Back"
            title="Back"
            @click="router.back()"
          >
            <span class="i-mdi-arrow-left" />
          </button>
          <img :src="avatarOf(profile.username)" alt="" />
          <div>
            <h1>{{ profile.username }}</h1>
            <p class="rating">
              <strong>
                {{ Math.round(profile.mmr).toLocaleString('en') }} MMR
              </strong>
              <span
                v-if="friend"
                :class="{ 'is-offline': !friend.isOnline && !friend.isInGame }"
              >
                {{ describeStatus(friend) }}
              </span>
            </p>
          </div>
        </header>

        <div
          v-if="relation && relation !== 'me'"
          class="actions"
          data-in="left"
          style="--i: 1"
        >
          <template v-if="relation === 'blocked'">
            <p>You blocked {{ profile.username }}.</p>
            <button
              class="btn px-cut"
              :disabled="isUnblocking"
              @click="unblockPlayer({ userId: profile.id })"
            >
              Unblock
            </button>
          </template>
          <template v-else-if="asking === 'block'">
            <p class="explanation">
              Block {{ profile.username }}?
              <small>
                <template v-if="friend">
                  They will be removed from your friends.
                </template>
                You won’t get their friend requests, and they won’t be told.
              </small>
            </p>
            <button
              class="btn is-danger px-cut"
              :disabled="isBlocking"
              @click="block"
            >
              Block
            </button>
            <button class="btn px-cut" @click="asking = null">Cancel</button>
          </template>
          <template v-else-if="friend && asking === 'remove'">
            <p>Remove {{ profile.username }} from your friends?</p>
            <button
              class="btn is-danger px-cut"
              :disabled="isRemoving"
              @click="remove"
            >
              Remove
            </button>
            <button class="btn px-cut" @click="asking = null">Keep</button>
          </template>
          <template v-else-if="friend">
            <ChallengeActions :friend="friend" />
            <button class="btn px-cut" @click="openChat(friend.id)">
              <span class="i-mdi-message-text" />
              Message
            </button>
            <button class="btn px-cut" @click="asking = 'remove'">
              <span class="i-mdi-account-remove" />
              Remove friend
            </button>
          </template>
          <template v-else-if="request">
            <button
              class="btn is-main px-cut"
              :disabled="isAnswering"
              @click="accept({ friendRequestId: request.id })"
            >
              Accept friend request
            </button>
            <button
              class="btn px-cut"
              :disabled="isAnswering"
              @click="decline({ friendRequestId: request.id })"
            >
              Decline
            </button>
          </template>
          <button
            v-else
            class="btn is-main px-cut"
            :disabled="isRequested || isSending"
            @click="sendRequest({ receiverUsername: profile.username })"
          >
            <span class="i-mdi-account-plus" />
            {{ isRequested ? 'Friend request sent' : 'Add as a friend' }}
          </button>
          <button
            v-if="relation !== 'blocked' && !asking"
            class="btn px-cut"
            @click="asking = 'block'"
          >
            <span class="i-mdi-cancel" />
            Block
          </button>
        </div>

        <dl v-if="stats" data-in="left" style="--i: 2">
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
      </section>

      <ProfileGames v-if="profile.canSeeMatchHistory" :slug="slug" />
      <p v-else class="private" data-in="right" style="--i: 2">
        <span class="i-mdi-lock" />
        Only {{ profile.username }}’s friends can see their match history.
      </p>
    </template>
  </main>
</template>

<style scoped lang="postcss">
.missing {
  position: absolute;
  left: 3rem;
  top: 7.5rem;
  font-size: 1.3rem;
  text-shadow: 0 0.12rem 0.5rem var(--ink);
  p {
    margin-block: 0.8rem 1.6rem;
  }
}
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
  .explanation {
    flex-basis: 100%;
  }
  small {
    display: block;
    margin-top: 0.3rem;
    font-size: 1.1rem;
    font-weight: 400;
    color: var(--soft);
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
  .private {
    top: 6.4rem;
  }
}
</style>
