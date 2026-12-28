<script setup lang="ts">
import LobbyChat from './LobbyChat.vue';
import LobbyForm from './LobbyForm.vue';
import LobbyList from './LobbyList.vue';
import LobbyTable from './LobbyTable.vue';
import { provideLobbies } from './useLobbies';

/** The games players set up themselves: the list on the left, the chosen one around the pool. */
definePage({
  name: 'ClientV2Lobbies'
});

const { lobbies, lobby, isCreating, joinedId } = provideLobbies();
</script>

<template>
  <main class="lobbies">
    <LobbyList />
    <LobbyForm v-if="isCreating && !joinedId" />
    <Transition v-else name="table" mode="out-in">
      <LobbyTable v-if="lobby" :key="lobby.id" :lobby="lobby" />
      <p v-else-if="lobbies && !lobbies.length" class="empty">
        <strong>No lobby is open</strong>
        Create one, and it shows up here for everyone.
      </p>
    </Transition>
    <LobbyChat v-if="joinedId" :key="joinedId" :lobby-id="joinedId" />
  </main>
</template>

<style scoped lang="postcss">
.empty {
  position: absolute;
  left: 53%;
  top: 56%;
  width: max-content;
  translate: -50%;
  padding: 1rem 1.6rem 1.2rem;
  text-align: center;
  font-size: 1.25rem;
  background: rgb(from var(--ink) r g b / 0.78);
  strong {
    display: block;
    font: 700 2.4rem/1.2 var(--display);
  }
}
.table-enter-active {
  transition:
    scale 0.5s var(--spring),
    opacity 0.15s;
}
.table-leave-active {
  transition: opacity 0.1s;
}
.table-enter-from {
  scale: 0.9;
  opacity: 0;
}
.table-leave-to {
  opacity: 0;
}
</style>
