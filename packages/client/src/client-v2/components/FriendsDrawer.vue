<script setup lang="ts">
import type { UserId } from '@game/api';
import {
  useAcceptFriendRequest,
  useDeclineFriendRequest,
  useFriendlyChallenges,
  useFriends,
  useMarkFriendRequestsAsSeen,
  usePendingFriendRequests,
  useSendFriendRequest
} from '@/friend/composables/useFriends';
import { avatarOf } from '../avatars';
import { useDrawers } from '../composables/useDrawers';
import { describeStatus, type Friend } from '../composables/useFriendChallenge';
import { useStage } from '../composables/useStage';
import ChallengeActions from './ChallengeActions.vue';
import Drawer from './Drawer.vue';
import FriendChat from './FriendChat.vue';

const { playSound } = useStage();
const { drawer, chatId } = useDrawers();
const { data: friends, error: friendsError } = useFriends();
const { data: requests } = usePendingFriendRequests();
const { data: challenges } = useFriendlyChallenges();

const isConnected = (friend: Friend) => friend.isOnline || friend.isInGame;
const groups = computed(() =>
  [
    { title: 'Online', friends: friends.value?.filter(isConnected) ?? [] },
    {
      title: 'Offline',
      friends: friends.value?.filter(friend => !isConnected(friend)) ?? []
    }
  ].filter(group => group.friends.length)
);
const callOf = ({ id }: Friend) => {
  const { incoming = [], outgoing = [] } = challenges.value ?? {};
  if (incoming.some(({ challenger }) => challenger.id === id)) {
    return 'Challenges you!';
  }
  return outgoing.some(({ challenged }) => challenged.id === id)
    ? 'Challenge sent'
    : null;
};
const statusClass = (friend: Friend) => {
  if (friend.isInGame) return 'is-game';
  return friend.isOnline ? 'is-online' : 'is-offline';
};

// --- messages
const chat = computed(() =>
  friends.value?.find(({ id }) => id === chatId.value)
);
const toggleChat = (id: UserId) => {
  chatId.value = chatId.value === id ? null : id;
};

// --- friend requests
const { mutate: markAsSeen } = useMarkFriendRequestsAsSeen();
watch([drawer, requests], () => {
  if (drawer.value !== 'friends') return;
  if (requests.value?.some(({ seen }) => !seen)) markAsSeen({});
});
const { mutate: accept } = useAcceptFriendRequest();
const { mutate: decline } = useDeclineFriendRequest();

const newName = ref('');
const { mutate: sendRequest, isLoading: isSending } = useSendFriendRequest(
  () => {
    newName.value = '';
  }
);
const add = async () => {
  const receiverUsername = newName.value.trim();
  if (!receiverUsername || isSending.value) return;
  if (!(await sendRequest({ receiverUsername }))) playSound('sfx_ui_error');
};
</script>

<template>
  <Drawer name="friends" label="Friends" is-side-on-phones>
    <Transition name="chat">
      <FriendChat v-if="chat" :key="chat.id" :friend="chat" class="chat" />
    </Transition>

    <header>
      <h2>Friends</h2>
      <form @submit.prevent="add">
        <input
          v-model="newName"
          class="field"
          placeholder="Add a friend by name"
          aria-label="Name of the player to add"
          autocomplete="off"
          spellcheck="false"
        />
        <button
          class="btn is-main px-cut"
          :disabled="!newName.trim() || isSending"
        >
          Add
        </button>
      </form>
    </header>

    <div class="lists scroll">
      <section v-if="requests?.length">
        <h3>Friend requests</h3>
        <ul>
          <li v-for="{ id, sender } in requests" :key="id">
            <RouterLink
              class="who"
              :title="`See ${sender.username}’s profile`"
              :to="{ name: 'ClientV2Profile', params: { slug: sender.slug } }"
            >
              <img :src="avatarOf(sender.username)" alt="" />
              <span>
                <strong>{{ sender.username }}</strong>
                <small>Wants to be friends</small>
              </span>
            </RouterLink>
            <button
              class="btn is-main px-cut"
              @click="accept({ friendRequestId: id })"
            >
              Accept
            </button>
            <button
              class="btn px-cut"
              @click="decline({ friendRequestId: id })"
            >
              Decline
            </button>
          </li>
        </ul>
      </section>

      <section v-for="group in groups" :key="group.title">
        <h3>{{ group.title }}</h3>
        <TransitionGroup tag="ul" name="friend">
          <li
            v-for="friend in group.friends"
            :key="friend.id"
            :class="[
              statusClass(friend),
              {
                'is-calling': callOf(friend),
                'is-talking': chatId === friend.id
              }
            ]"
          >
            <RouterLink
              class="who"
              :title="`See ${friend.username}’s profile`"
              :to="{ name: 'ClientV2Profile', params: { slug: friend.slug } }"
            >
              <img :src="avatarOf(friend.username)" alt="" />
              <span>
                <strong>{{ friend.username }}</strong>
                <small>{{ callOf(friend) ?? describeStatus(friend) }}</small>
              </span>
            </RouterLink>
            <ChallengeActions :friend="friend" />
            <button
              class="btn talk"
              :aria-label="`Messages with ${friend.username}${friend.unreadMessagesCount ? `, ${friend.unreadMessagesCount} unread` : ''}`"
              title="Messages"
              :aria-pressed="chatId === friend.id"
              @click="toggleChat(friend.id)"
            >
              <span class="i-mdi-message-text" />
              <em v-if="friend.unreadMessagesCount">
                {{ friend.unreadMessagesCount }}
              </em>
            </button>
          </li>
        </TransitionGroup>
      </section>
      <p v-if="friendsError" class="empty">
        Your friends couldn’t be loaded. Try again in a moment.
      </p>
      <p v-else-if="!friends" class="empty">Loading…</p>
      <p v-else-if="!friends.length" class="empty">
        No friends yet. Add one by name above.
      </p>
    </div>
  </Drawer>
</template>

<style scoped lang="postcss">
header {
  padding: 1.6rem 1.6rem 0;
}
h2 {
  font-size: 2.2rem;
}
form {
  display: flex;
  gap: 0.6rem;
  margin-top: 1rem;
  font-size: 1.1rem;
}
.lists {
  min-height: 0;
  margin: 0.4rem 0.4rem 0.6rem;
  padding: 0 0.6rem 0.8rem;
}
h3 {
  padding: 1rem 0.6rem 0.4rem;
  font:
    700 1.1rem/1.2 'Lato',
    sans-serif;
  color: var(--gold);
}
ul {
  position: relative;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.45rem 0.6rem;
  transition: background 0.2s;
  &:hover {
    background: #ffffff0d;
  }
  &.is-talking {
    background: color-mix(in srgb, var(--cyan) 16%, var(--surface));
  }
}
.who {
  flex: 1;
  padding: 0;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  img {
    flex: none;
    width: 3.6rem;
    transition: scale 0.4s var(--spring);
  }
  &:hover img {
    scale: 1.12;
  }
  span {
    min-width: 0;
  }
  strong {
    display: block;
    overflow: hidden;
    font: 700 1.45rem/1.1 var(--display);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  small {
    font-size: 1rem;
    white-space: nowrap;
    color: var(--soft);
  }
}
.is-online small {
  color: #7fe3ab;
}
.is-game small {
  color: var(--gold);
}
.is-calling small {
  color: #ff9fcb;
}
.is-offline {
  img {
    filter: grayscale(1) brightness(0.6);
  }
  strong,
  small {
    color: var(--mute);
  }
}
.talk {
  position: relative;
  width: 2.5em;
  padding: 0;
  font-size: 1.15rem;
  color: var(--soft);
  background: none;
  &:hover,
  &[aria-pressed='true'] {
    color: var(--cyan);
  }
  em {
    position: absolute;
    top: 0;
    right: 0;
    min-width: 1.25rem;
    padding-inline: 0.25rem;
    font-size: 0.9rem;
    font-style: normal;
    line-height: 1.25rem;
    text-align: center;
    color: white;
    background: #c8326f;
  }
}
.empty {
  padding: 1rem 0.6rem;
  font-size: 1.1rem;
  color: var(--soft);
}

.friend-move,
.friend-enter-active {
  transition:
    translate 0.5s var(--spring),
    transform 0.5s var(--spring),
    opacity 0.2s;
}
.friend-enter-from {
  opacity: 0;
  translate: 4rem 0;
}

/* beside the list, so that both stay in sight */
.chat {
  position: absolute;
  top: 0;
  right: calc(100% + 0.8rem);
}
.chat-enter-active {
  transition:
    opacity 0.12s,
    translate 0.45s var(--spring);
}
.chat-leave-active {
  display: none;
}
.chat-enter-from {
  opacity: 0;
  translate: 3rem 0;
}
.is-compact .chat {
  bottom: 0;
  right: 100%;
  height: auto;
  max-height: none;
}
</style>
