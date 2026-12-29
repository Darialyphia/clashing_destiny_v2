<script setup lang="ts">
import { FRIEND_MESSAGE_MAX_LENGTH, type EmoteId } from '@game/api';
import { onClickOutside } from '@vueuse/core';
import { useMe } from '@/auth/composables/useMe';
import EmoteGrid from '@/emotes/EmoteGrid.vue';
import EmoteImage from '@/emotes/EmoteImage.vue';
import { useBodyClass } from '@/shared/composables/useBodyClass';
import {
  useConversation,
  useMarkConversationAsRead,
  useSendFriendEmote,
  useSendFriendMessage
} from '@/friend/composables/useFriends';
import { useDrawers } from '../composables/useDrawers';
import type { Friend } from '../composables/useFriendChallenge';
import { useStage } from '../composables/useStage';

const { friend } = defineProps<{ friend: Friend }>();
const { playSound } = useStage();
const { chatId } = useDrawers();
useBodyClass('has-friend-chat');
const { data: me } = useMe();

const {
  data: newestFirst,
  isDone,
  isLoading,
  isLoadingMore,
  loadMore
} = useConversation(() => friend.id);
// a message can be on two pages while new ones arrive
const messages = computed(() =>
  [
    ...new Map(newestFirst.value.map(message => [message.id, message])).values()
  ].reverse()
);

const { mutate: markAsRead } = useMarkConversationAsRead();
watch(
  () => friend.unreadMessagesCount,
  count => {
    if (count) markAsRead({ friendId: friend.id });
  },
  { immediate: true }
);

// --- the newest message stays in sight, except while reading older ones
const messageList = useTemplateRef('messageList');
/** the messages up to this one were there when the conversation opened */
const lastKnownAt = ref(Infinity);
watch(
  () => messages.value.at(-1)?.id,
  async () => {
    if (lastKnownAt.value === Infinity && !isLoading.value) {
      lastKnownAt.value = messages.value.at(-1)?.sentAt ?? 0;
    }
    await nextTick();
    messageList.value?.scrollTo({ top: messageList.value.scrollHeight });
  },
  { immediate: true }
);
watch(isLoading, () => {
  if (!messages.value.length) lastKnownAt.value = 0;
});

const NEAR_TOP = 40;
const onScroll = () => {
  const list = messageList.value;
  if (!list || list.scrollTop > NEAR_TOP) return;
  if (isLoading.value || isDone.value || isLoadingMore.value) return;
  const { scrollHeight } = list;
  loadMore();
  watch(
    () => messages.value.length,
    async () => {
      await nextTick();
      list.scrollTop += list.scrollHeight - scrollHeight;
    },
    { once: true }
  );
};

// --- writing
const text = ref('');
const input = useTemplateRef('input');
onMounted(() => input.value?.focus({ preventScroll: true }));
const { mutate: sendMessage, isLoading: isSending } = useSendFriendMessage();
const send = async () => {
  if (!text.value.trim() || isSending.value) return;
  playSound('sfx_ui_tab_in');
  const result = await sendMessage({ friendId: friend.id, text: text.value });
  if (result?.success) text.value = '';
};

// an emote goes on its own, whatever is being written
const isPickerOpen = ref(false);
onClickOutside(useTemplateRef<HTMLElement>('emotes'), () => {
  isPickerOpen.value = false;
});
const { mutate: sendEmote, isLoading: isSendingEmote } = useSendFriendEmote();
const pickEmote = (emoteId: EmoteId) => {
  isPickerOpen.value = false;
  playSound('sfx_ui_tab_in');
  void sendEmote({ friendId: friend.id, emoteId });
};
</script>

<template>
  <section class="friend-chat" :aria-label="`Messages with ${friend.username}`">
    <i class="px-frame px-cut" />
    <header>
      <h2>
        <RouterLink
          title="See the profile"
          :to="{ name: 'ClientV2Profile', params: { slug: friend.slug } }"
        >
          {{ friend.username }}
        </RouterLink>
      </h2>
      <button
        class="close"
        aria-label="Close the conversation"
        @click="chatId = null"
      >
        <span class="i-mdi-close" />
      </button>
    </header>

    <ol
      ref="messageList"
      class="messages scroll"
      aria-live="polite"
      @scroll="onScroll"
    >
      <li v-if="isLoading || isLoadingMore" class="empty">Loading…</li>
      <li v-else-if="!messages.length" class="empty">
        No messages yet. Say hi!
      </li>
      <li
        v-for="message in messages"
        :key="message.id"
        class="px-cut"
        :class="{
          'is-mine': message.authorId === me?.id,
          'is-emote': message.emoteId,
          'is-new': message.sentAt > lastKnownAt
        }"
      >
        <EmoteImage
          v-if="message.emoteId"
          :id="message.emoteId"
          class="emote"
        />
        <template v-else>{{ message.text }}</template>
      </li>
    </ol>

    <form @submit.prevent="send">
      <div ref="emotes" @keydown.esc.stop="isPickerOpen = false">
        <button
          type="button"
          class="btn emotes"
          aria-label="Emotes"
          title="Emotes"
          :aria-expanded="isPickerOpen"
          @click="isPickerOpen = !isPickerOpen"
        >
          <span class="i-mdi-emoticon-happy-outline" />
        </button>
        <div v-if="isPickerOpen" class="picker">
          <i class="px-frame px-cut" />
          <EmoteGrid :disabled="isSendingEmote" @pick="pickEmote" />
        </div>
      </div>
      <textarea
        ref="input"
        v-model="text"
        class="field"
        rows="1"
        :maxlength="FRIEND_MESSAGE_MAX_LENGTH"
        :placeholder="`Write to ${friend.username}`"
        :aria-label="`Write to ${friend.username}`"
        @keydown.enter.exact.prevent="send"
      />
      <button class="btn is-main px-cut" :disabled="!text.trim() || isSending">
        Send
      </button>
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
  &.is-new {
    animation: say 0.45s var(--spring);
  }
  &.is-mine {
    align-self: flex-end;
    transform-origin: 100% 100%;
    background: color-mix(in srgb, var(--cyan-deep) 75%, var(--surface));
  }
  &.is-emote {
    padding: 0;
    background: none;
    clip-path: none;
    .emote {
      width: 6.4rem;
      height: 6.4rem;
    }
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
  position: relative;
  display: flex;
  align-items: flex-end;
  gap: 0.6rem;
  padding: 0.8rem 1.4rem 1.4rem;
  font-size: 1.1rem;
}
.emotes {
  width: 2.5em;
  padding: 0;
  font-size: 1.3em;
  color: var(--soft);
  background: none;
  &:hover,
  &[aria-expanded='true'] {
    color: var(--cyan);
  }
}
.picker {
  --emote: 5rem;
  isolation: isolate;
  position: absolute;
  z-index: 1;
  left: 1.4rem;
  bottom: 100%;
  padding: 1rem;
  animation: say 0.3s var(--spring);
  transform-origin: 0 100%;
}
textarea {
  field-sizing: content;
  max-height: 8em;
  line-height: 1.5;
  resize: none;
  scrollbar-width: none;
}
</style>
