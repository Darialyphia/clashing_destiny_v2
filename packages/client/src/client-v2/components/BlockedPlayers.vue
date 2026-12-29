<script setup lang="ts">
import type { UserId } from '@game/api';
import {
  useBlockedPlayers,
  useUnblockPlayer
} from '@/friend/composables/useFriends';
import { avatarOf } from '../avatars';
import { useStage } from '../composables/useStage';

/** The players the player blocked, to unblock them. */
const { playSound } = useStage();
const { data: players, error } = useBlockedPlayers();
const { mutate: unblockPlayer, isLoading } = useUnblockPlayer();
const unblock = async (userId: UserId) => {
  if (await unblockPlayer({ userId })) playSound('sfx_ui_tab_in');
};
</script>

<template>
  <p v-if="error" class="note">
    Your blocked players couldn’t be loaded. Try again in a moment.
  </p>
  <p v-else-if="!players" class="note">Loading…</p>
  <p v-else-if="!players.length" class="note">
    You haven’t blocked anyone. You can block a player from their profile.
  </p>
  <template v-else>
    <p class="note">You don’t get their friend requests. They aren’t told.</p>
    <ul>
      <li v-for="{ id, username, slug } in players" :key="id">
        <RouterLink
          class="who"
          :title="`See ${username}’s profile`"
          :to="{ name: 'ClientV2Profile', params: { slug } }"
        >
          <img :src="avatarOf(username)" alt="" />
          <strong>{{ username }}</strong>
        </RouterLink>
        <button
          class="btn px-cut"
          :aria-label="`Unblock ${username}`"
          :disabled="isLoading"
          @click="unblock(id)"
        >
          Unblock
        </button>
      </li>
    </ul>
  </template>
</template>

<style scoped lang="postcss">
.note {
  color: var(--soft);
}
ul {
  margin-top: 0.8rem;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding-block: 0.45rem;
}
.who {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  img {
    flex: none;
    width: 3.2rem;
  }
  strong {
    overflow: hidden;
    font: 700 1.45rem/1.1 var(--display);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}
</style>
