<script setup lang="ts">
import { LOBBY_MESSAGE_MAX_LENGTH, type LobbyId } from '@game/api';
import { useStage } from '@/client-v2/composables/useStage';
import { useLobbyChat } from '@/lobby/composables/useLobbyChat';

/** What the players and the spectators of a lobby say to each other, above Play. */
const { lobbyId } = defineProps<{ lobbyId: LobbyId }>();

const { playSound } = useStage();
const { messages, error, text, send } = useLobbyChat(
  () => lobbyId,
  useTemplateRef<HTMLElement>('list')
);
const onSend = () => {
  if (text.value.trim()) playSound('sfx_ui_tab_in');
  void send();
};
</script>

<template>
  <section class="lobby-chat" aria-label="Lobby chat" data-in="right">
    <i class="px-frame px-cut" />
    <ol ref="list" class="messages scroll" aria-live="polite">
      <li v-if="error" class="empty">The messages couldn’t be loaded.</li>
      <li v-else-if="!messages" class="empty">Loading…</li>
      <li v-else-if="!messages.length" class="empty">
        Everyone in the lobby can read what you write here.
      </li>
      <li
        v-for="message in messages"
        :key="message.id"
        :class="{ 'is-mine': message.isMine, 'is-first': message.isFirst }"
      >
        <strong v-if="message.isFirst && !message.isMine">
          {{ message.authorName }}
        </strong>
        <p class="px-cut">{{ message.text }}</p>
      </li>
    </ol>

    <form @submit.prevent="onSend">
      <textarea
        v-model="text"
        class="field"
        rows="1"
        :maxlength="LOBBY_MESSAGE_MAX_LENGTH"
        placeholder="Write to the lobby"
        aria-label="Write to the lobby"
        @keydown.enter.exact.prevent="onSend"
      />
      <button class="btn is-main px-cut" :disabled="!text.trim()">Send</button>
    </form>
  </section>
</template>

<style scoped lang="postcss">
/* between the top bar and the deck next to Play: see PlayDock.vue */
.lobby-chat {
  position: absolute;
  right: 3rem;
  top: 7.5rem;
  bottom: 21rem;
  width: 27rem;
  isolation: isolate;
  display: flex;
  flex-direction: column;
}
/* the newest message is at the bottom, even when there are few */
.messages {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
  margin: 0.4rem 0.4rem 0;
  padding: 0.6rem 0.9rem;
  list-style: none;
  &::before {
    content: '';
    margin-top: auto;
  }
}
li {
  max-width: 85%;
  &.is-first:not(:first-child) {
    margin-top: 0.5rem;
  }
  strong {
    display: block;
    padding-bottom: 0.2rem;
    font-size: 1rem;
    color: var(--gold);
  }
  p {
    width: fit-content;
    padding: 0.5rem 0.9rem 0.6rem;
    font-size: 1.12rem;
    overflow-wrap: anywhere;
    white-space: pre-line;
    background: var(--raised);
  }
  &.is-mine {
    align-self: flex-end;
    p {
      margin-left: auto;
      background: color-mix(in srgb, var(--cyan-deep) 75%, var(--surface));
    }
  }
  &.empty {
    align-self: center;
    text-align: center;
    font-size: 1.12rem;
    color: var(--soft);
  }
}
form {
  display: flex;
  align-items: flex-end;
  gap: 0.6rem;
  padding: 0.6rem 1.1rem 1.1rem;
  font-size: 1.1rem;
}
textarea {
  field-sizing: content;
  max-height: 8em;
  line-height: 1.5;
  resize: none;
  scrollbar-width: none;
}
.is-compact .lobby-chat {
  top: 6.6rem;
  bottom: 20.2rem;
  .messages {
    padding: 0.3rem 0.7rem;
  }
  form {
    padding: 0.4rem 0.8rem 0.8rem;
  }
}
</style>
