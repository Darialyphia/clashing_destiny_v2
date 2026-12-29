<script setup lang="ts">
import UiButton from '@/ui/components/UiButton.vue';
import UiIconButton from '@/ui/components/UiIconButton.vue';
import EmoteImage from '@/emotes/EmoteImage.vue';
import { useMe } from '@/auth/composables/useMe';
import { FRIEND_MESSAGE_MAX_LENGTH, type Friends } from '@game/api';
import {
  useConversation,
  useMarkConversationAsRead,
  useSendFriendMessage
} from '../composables/useFriends';

const { friend } = defineProps<{ friend: Friends[number] }>();
const emit = defineEmits<{ close: [] }>();

const { data: me } = useMe();
const {
  data: newestFirst,
  isDone,
  isLoading,
  isLoadingMore,
  loadMore
} = useConversation(() => friend.id);

const messages = computed(() => {
  // page boundaries can shift while messages arrive, so make sure each message is shown once
  const seen = new Set<string>();
  return newestFirst.value
    .filter(message => {
      if (seen.has(message.id)) return false;
      seen.add(message.id);
      return true;
    })
    .reverse();
});

const { mutate: markAsRead } = useMarkConversationAsRead();
watch(
  () => friend.unreadMessagesCount,
  count => {
    if (count > 0) markAsRead({ friendId: friend.id });
  },
  { immediate: true }
);

const scroller = useTemplateRef('scroller');
const scrollToBottom = () => {
  nextTick(() => {
    if (!scroller.value) return;
    scroller.value.scrollTop = scroller.value.scrollHeight;
  });
};

// stick to the bottom when a new message arrives, but not when older ones are loaded
watch(
  () => messages.value.at(-1)?.id,
  () => scrollToBottom(),
  { immediate: true }
);

const onScroll = () => {
  if (!scroller.value) return;
  if (scroller.value.scrollTop > 40) return;
  if (isDone.value || isLoadingMore.value) return;

  const previousHeight = scroller.value.scrollHeight;
  loadMore();
  // keep the visible messages in place once the older ones are rendered above them
  const stop = watch(messages, () => {
    nextTick(() => {
      if (scroller.value) {
        scroller.value.scrollTop +=
          scroller.value.scrollHeight - previousHeight;
      }
    });
    stop();
  });
};

const text = ref('');
const { mutate: sendMessage, isLoading: isSending } = useSendFriendMessage();
const canSend = computed(
  () =>
    text.value.trim().length > 0 &&
    text.value.trim().length <= FRIEND_MESSAGE_MAX_LENGTH
);
const submit = async () => {
  if (!canSend.value) return;
  const result = await sendMessage({ friendId: friend.id, text: text.value });
  if (result?.success) text.value = '';
};
</script>

<template>
  <div class="conversation">
    <header>
      <h3>{{ friend.username }}</h3>
      <UiIconButton
        icon="material-symbols:close-rounded"
        class="ghost-button"
        aria-label="Close conversation"
        @click="emit('close')"
      />
    </header>

    <div ref="scroller" class="messages fancy-scrollbar" @scroll="onScroll">
      <p v-if="isLoading" class="empty-state">Loading...</p>
      <p v-else-if="!messages.length" class="empty-state">
        No messages yet. Say hi!
      </p>
      <p v-if="isLoadingMore" class="empty-state">Loading older messages...</p>
      <p
        v-for="message in messages"
        :key="message.id"
        class="message"
        :class="{ 'is-mine': message.authorId === me?.id }"
      >
        <EmoteImage v-if="message.emoteId" :id="message.emoteId" />
        <template v-else>{{ message.text }}</template>
      </p>
    </div>

    <form @submit.prevent="submit">
      <textarea
        v-model="text"
        :maxlength="FRIEND_MESSAGE_MAX_LENGTH"
        rows="2"
        placeholder="Write a message"
        @keydown.enter.exact.prevent="submit"
      />
      <UiButton
        class="primary-button"
        :disabled="!canSend"
        :is-loading="isSending"
      >
        Send
      </UiButton>
    </form>
  </div>
</template>

<style scoped lang="postcss">
.conversation {
  display: grid;
  grid-template-rows: auto 1fr auto;
  flex: 1;
  min-height: 0;
  gap: var(--size-3);
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--size-2);
  padding-bottom: var(--size-2);
  border-bottom: solid var(--border-size-1) var(--border-dimmed);
}

h3 {
  font-size: var(--font-size-3);
}

.messages {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
  min-height: 0;
}

.message {
  max-width: 80%;
  align-self: flex-start;
  padding: var(--size-2) var(--size-3);
  border-radius: var(--radius-3);
  border-bottom-left-radius: var(--radius-1);
  background: var(--gray-9);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  &.is-mine {
    align-self: flex-end;
    border-bottom-left-radius: var(--radius-3);
    border-bottom-right-radius: var(--radius-1);
    background: var(--primary);
    color: black;
  }
}

.empty-state {
  color: var(--text-2);
  text-align: center;
}

form {
  display: flex;
  gap: var(--size-2);
  align-items: end;
}

textarea {
  flex: 1;
  resize: none;
  padding: var(--size-2);
  border-radius: var(--radius-2);
  background: var(--gray-11);
  border: solid var(--border-size-1) var(--border-dimmed);
  &:focus-visible {
    outline: none;
    border-color: var(--primary);
  }
}

.empty-state {
  margin-block: auto;
}
</style>
