<script setup lang="ts">
import { PopoverRoot, PopoverTrigger } from 'reka-ui';
import FriendsPopover from './FriendsPopover.vue';
import { useUnseenFriendNotificationsCount } from '../composables/useFriends';

const isOpened = ref(false);
const notificationsCount = useUnseenFriendNotificationsCount();
</script>

<template>
  <div>
    <PopoverRoot v-model:open="isOpened">
      <PopoverTrigger as-child>
        <button
          class="friends-button"
          :class="{ 'is-opened': isOpened }"
          aria-label="Friends"
        >
          <span v-if="notificationsCount > 0" class="chip">
            {{ notificationsCount }}
          </span>
        </button>
      </PopoverTrigger>
      <FriendsPopover :is-opened="isOpened" />
    </PopoverRoot>
  </div>
</template>

<style scoped lang="postcss">
.friends-button {
  width: 48px;
  height: 36px;
  background-image: url('@/assets/icons/friends.png');
  background-size: cover;
  position: relative;
  &:hover,
  &.is-opened {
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
