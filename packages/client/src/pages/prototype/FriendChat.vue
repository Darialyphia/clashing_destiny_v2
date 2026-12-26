<script setup lang="ts">
import { FRIEND_MESSAGE_MAX_LENGTH } from '@game/api';
import type { Friend } from './prototypeSocial';
import { usePrototype } from './usePrototype';

const { friend } = defineProps<{ friend: Friend }>();
const { social, openProfile, playSound } = usePrototype();

const text = ref('');
const input = useTemplateRef('input');
onMounted(() => input.value?.focus({ preventScroll: true }));

const messageList = useTemplateRef('messageList');
watch(
  () => friend.messages.length,
  async () => {
    await nextTick();
    messageList.value?.scrollTo({ top: messageList.value.scrollHeight });
  },
  { immediate: true }
);

const send = () => {
  if (!text.value.trim()) return;
  social.send(friend.name, text.value);
  text.value = '';
  playSound('sfx_ui_tab_in');
};
</script>

<template>
  <section class="friend-chat" :aria-label="`Messages with ${friend.name}`">
    <i class="px-frame px-cut" />
    <header>
      <h2>
        <button title="See the profile" @click="openProfile(friend.name)">
          {{ friend.name }}
        </button>
      </h2>
      <button
        class="close"
        aria-label="Close the conversation"
        @click="social.chatName.value = null"
      >
        <span class="i-mdi-close" />
      </button>
    </header>

    <ol ref="messageList" class="messages scroll" aria-live="polite">
      <li v-if="!friend.messages.length" class="empty">
        No messages yet. Say hi!
      </li>
      <li
        v-for="message in friend.messages"
        :key="message.id"
        class="px-cut"
        :class="{ 'is-mine': message.isMine }"
      >
        {{ message.text }}
      </li>
    </ol>

    <form @submit.prevent="send">
      <textarea
        ref="input"
        v-model="text"
        class="field"
        rows="1"
        :maxlength="FRIEND_MESSAGE_MAX_LENGTH"
        :placeholder="`Write to ${friend.name}`"
        :aria-label="`Write to ${friend.name}`"
        @keydown.enter.exact.prevent="send"
      />
      <button class="btn is-main px-cut" :disabled="!text.trim()">Send</button>
    </form>
  </section>
</template>

<style scoped lang="postcss">
.friend-chat {
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: 28rem;
  height: 34rem;
  max-height: calc(100dvh - 7.25rem);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.2rem 1.4rem 0.8rem;
}
h2 {
  font-size: 1.9rem;
  button {
    padding: 0;
  }
}
.close {
  display: grid;
  place-items: center;
  width: 2.6rem;
  height: 2.6rem;
  font-size: 1.6rem;
  color: var(--soft);
  &:hover {
    color: white;
  }
}
/* the newest message is at the bottom, even when there are few */
.messages {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 0 0.4rem;
  padding: 0.6rem 1rem;
  list-style: none;
  &::before {
    content: '';
    margin-top: auto;
  }
}
li {
  max-width: 85%;
  padding: 0.6rem 1rem 0.7rem;
  font-size: 1.12rem;
  overflow-wrap: anywhere;
  background: var(--raised);
  transform-origin: 0 100%;
  animation: say 0.45s var(--spring);
  &.is-mine {
    align-self: flex-end;
    transform-origin: 100% 100%;
    background: color-mix(in srgb, var(--cyan-deep) 75%, var(--surface));
  }
  &.empty {
    align-self: center;
    background: none;
    color: var(--soft);
  }
}
@keyframes say {
  from {
    scale: 0.6;
    opacity: 0;
  }
}
form {
  display: flex;
  align-items: flex-end;
  gap: 0.6rem;
  padding: 0.8rem 1.4rem 1.4rem;
  font-size: 1.1rem;
}
textarea {
  field-sizing: content;
  max-height: 8em;
  line-height: 1.5;
  resize: none;
  scrollbar-width: none;
}
</style>
