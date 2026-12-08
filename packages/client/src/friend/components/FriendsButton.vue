<script setup lang="ts">
import FriendsDrawer from './FriendsDrawer.vue';
import { useUnseenFriendNotificationsCount } from '../composables/useFriends';

const isOpened = ref(false);
const notificationsCount = useUnseenFriendNotificationsCount();
</script>

<template>
  <div>
    <button
      class="friends-button"
      aria-label="Friends"
      @click="isOpened = true"
    >
      <span v-if="notificationsCount > 0" class="chip">
        {{ notificationsCount }}
      </span>
    </button>
    <FriendsDrawer v-model:is-opened="isOpened" />
  </div>
</template>

<style scoped lang="postcss">
.friends-button {
  width: 32px;
  height: 32px;
  background-image: url('@/assets/icons/friends.png');
  background-size: cover;
  position: relative;
  &:hover {
    filter: brightness(1.3);
  }
}

.chip {
  padding: var(--size-05) var(--size-2);
  font-size: var(--font-size-0);
  font-weight: 500;
  background-color: var(--red-8);
  color: white;
  border-radius: var(--radius-round);
  position: absolute;
  top: -10px;
  right: -10px;
  @screen lt-lg {
    font-size: var(--font-size-00);
  }
}
</style>
