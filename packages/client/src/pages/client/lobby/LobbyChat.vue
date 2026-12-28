<script setup lang="ts">
import { useLobbyChat } from '@/lobby/composables/useLobbyChat';
import UiButton from '@/ui/components/UiButton.vue';
import UiTextInput from '@/ui/components/UiTextInput.vue';
import { LOBBY_MESSAGE_MAX_LENGTH, type LobbyDetails } from '@game/api';

const { lobby } = defineProps<{ lobby: LobbyDetails }>();

const { messages, error, text, send } = useLobbyChat(
  () => lobby.id,
  useTemplateRef<HTMLElement>('list')
);
</script>

<template>
  <ol ref="list" class="messages" aria-live="polite">
    <li v-if="error">The messages couldn't be loaded.</li>
    <li v-else-if="!messages">Loading...</li>
    <li v-else-if="!messages.length">No messages yet</li>
    <li v-for="message in messages" :key="message.id">
      <strong>{{ message.authorName }}:</strong>
      {{ message.text }}
    </li>
  </ol>
  <form @submit.prevent="send">
    <UiTextInput
      v-model="text"
      placeholder="Write to the lobby"
      aria-label="Write to the lobby"
      :maxlength="LOBBY_MESSAGE_MAX_LENGTH"
    />
    <UiButton class="primary-button" :disabled="!text.trim()">Send</UiButton>
  </form>
</template>

<style scoped lang="postcss">
.messages {
  overflow-y: auto;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--size-2);

  min-height: 0;
  padding: 0;

  list-style: none;
}

li {
  max-inline-size: none;
  overflow-wrap: anywhere;
}

form {
  display: flex;
  gap: var(--size-2);
  align-items: center;
}
</style>
