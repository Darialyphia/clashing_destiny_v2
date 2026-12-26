<script setup lang="ts">
import { assets } from '@/assets';
import ChallengeActions from './ChallengeActions.vue';
import Drawer from './Drawer.vue';
import FriendChat from './FriendChat.vue';
import { findPlayer } from './prototypePlayers';
import { STATUS_LABELS, type Friend } from './prototypeSocial';
import { usePrototype } from './usePrototype';

const { social, openProfile, playSound } = usePrototype();
const { friends, requests, chatName, chat } = social;

const groups = computed(() =>
  [
    {
      title: 'Online',
      friends: friends.value.filter(({ status }) => status !== 'offline')
    },
    {
      title: 'Offline',
      friends: friends.value.filter(({ status }) => status === 'offline')
    }
  ].filter(group => group.friends.length)
);
const statusOf = (friend: Friend) => {
  if (friend.challenge === 'received') return 'Challenges you!';
  if (friend.challenge === 'sent') return 'Challenge sent';
  return STATUS_LABELS[friend.status];
};
const avatarOf = (name: string) =>
  assets[`avatars/${findPlayer(name)?.avatar ?? 'argeon'}`].path;

const toggleChat = (name: string) => {
  chatName.value = chatName.value === name ? null : name;
};

const newName = ref('');
const problem = ref<string | null>(null);
const add = () => {
  if (!newName.value.trim()) return;
  problem.value = social.addFriend(newName.value);
  if (problem.value) playSound('sfx_ui_error');
  else newName.value = '';
};
</script>

<template>
  <Drawer name="friends" label="Friends">
    <Transition name="chat">
      <FriendChat v-if="chat" :key="chat.name" :friend="chat" class="chat" />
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
          :aria-invalid="!!problem"
          @input="problem = null"
        />
        <button class="btn is-main px-cut" :disabled="!newName.trim()">
          Add
        </button>
      </form>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
    </header>

    <div class="lists scroll">
      <section v-if="requests.length">
        <h3>Friend requests</h3>
        <ul>
          <li v-for="{ name } in requests" :key="name">
            <button
              class="who"
              :title="`See ${name}’s profile`"
              @click="openProfile(name)"
            >
              <img :src="avatarOf(name)" alt="" />
              <span>
                <strong>{{ name }}</strong>
                <small>Wants to be friends</small>
              </span>
            </button>
            <button
              class="btn is-main px-cut"
              @click="social.answerRequest(name, true)"
            >
              Accept
            </button>
            <button
              class="btn px-cut"
              @click="social.answerRequest(name, false)"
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
            :key="friend.name"
            :class="[
              `is-${friend.status}`,
              {
                'is-calling': friend.challenge,
                'is-talking': chatName === friend.name
              }
            ]"
          >
            <button
              class="who"
              :title="`See ${friend.name}’s profile`"
              @click="openProfile(friend.name)"
            >
              <img :src="avatarOf(friend.name)" alt="" />
              <span>
                <strong>{{ friend.name }}</strong>
                <small>{{ statusOf(friend) }}</small>
              </span>
            </button>
            <ChallengeActions :name="friend.name" />
            <button
              class="btn talk"
              :aria-label="`Messages with ${friend.name}${friend.unread ? `, ${friend.unread} unread` : ''}`"
              title="Messages"
              :aria-pressed="chatName === friend.name"
              @click="toggleChat(friend.name)"
            >
              <span class="i-mdi-message-text" />
              <em v-if="friend.unread">{{ friend.unread }}</em>
            </button>
          </li>
        </TransitionGroup>
      </section>
      <p v-if="!friends.length" class="empty">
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
.problem {
  margin-top: 0.5rem;
  font-size: 1.05rem;
  color: #ff9aa3;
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
.is-online small,
.is-lobby small {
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
</style>
