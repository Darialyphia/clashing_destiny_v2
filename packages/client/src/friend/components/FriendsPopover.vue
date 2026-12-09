<script setup lang="ts">
import UiDrawer from '@/ui/components/UiDrawer.vue';
import UiButton from '@/ui/components/UiButton.vue';
import UiTextInput from '@/ui/components/UiTextInput.vue';
import type { UserId } from '@game/api';
import {
  useAcceptFriendRequest,
  useDeclineFriendRequest,
  useFriendlyChallenges,
  useFriends,
  useMarkFriendRequestsAsSeen,
  usePendingFriendRequests,
  useSendFriendRequest
} from '../composables/useFriends';
import FriendListItem from './FriendListItem.vue';
import FriendConversation from './FriendConversation.vue';

const isOpened = defineModel<boolean>('isOpened', { required: true });

const { data: friends } = useFriends();
const { data: requests } = usePendingFriendRequests();
const { data: challenges } = useFriendlyChallenges();

const { mutate: markRequestsAsSeen } = useMarkFriendRequestsAsSeen();
watch(
  [isOpened, requests],
  () => {
    if (!isOpened.value) return;
    if (requests.value?.some(request => !request.seen)) {
      markRequestsAsSeen({});
    }
  },
  { immediate: true }
);

const conversationFriendId = ref<UserId | null>(null);
const conversationFriend = computed(() =>
  friends.value?.find(friend => friend.id === conversationFriendId.value)
);
watch(isOpened, opened => {
  if (!opened) conversationFriendId.value = null;
});

const username = ref('');
const { mutate: sendFriendRequest, isLoading: isSendingRequest } =
  useSendFriendRequest(() => {
    username.value = '';
  });

const { mutate: acceptRequest } = useAcceptFriendRequest();
const { mutate: declineRequest } = useDeclineFriendRequest();
</script>

<template>
  <UiDrawer v-model:is-opened="isOpened" title="Friends" position="left">
    <div class="friends-drawer surface">
      <FriendConversation
        v-if="conversationFriend"
        :key="conversationFriend.id"
        :friend="conversationFriend"
        @back="conversationFriendId = null"
      />

      <div v-else class="friends-list fancy-scrollbar">
        <h2>Friends</h2>

        <form
          class="add-friend"
          @submit.prevent="sendFriendRequest({ receiverUsername: username })"
        >
          <UiTextInput
            v-model="username"
            placeholder="Add a friend by username"
          />
          <UiButton
            class="primary-button"
            :disabled="!username.trim()"
            :is-loading="isSendingRequest"
          >
            Add
          </UiButton>
        </form>

        <section v-if="requests?.length">
          <h3>Friend requests</h3>
          <ul>
            <li v-for="request in requests" :key="request.id" class="request">
              <span>{{ request.sender.username }}</span>
              <div class="actions">
                <UiButton
                  class="primary-button"
                  @click="acceptRequest({ friendRequestId: request.id })"
                >
                  Accept
                </UiButton>
                <UiButton
                  class="ghost-button"
                  @click="declineRequest({ friendRequestId: request.id })"
                >
                  Decline
                </UiButton>
              </div>
            </li>
          </ul>
        </section>

        <section>
          <h3>Your friends</h3>
          <p v-if="!friends?.length" class="empty-state">
            You haven't added any friends yet.
          </p>
          <ul v-else>
            <FriendListItem
              v-for="friend in friends"
              :key="friend.id"
              :friend="friend"
              :challenges="challenges"
              @open-conversation="conversationFriendId = friend.id"
            />
          </ul>
        </section>
      </div>
    </div>
  </UiDrawer>
</template>

<style scoped lang="postcss">
.friends-drawer {
  height: 100%;
  padding: var(--size-5);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.friends-list {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--size-5);
}

.add-friend {
  display: flex;
  gap: var(--size-2);
  align-items: center;
}

h3 {
  margin-bottom: var(--size-2);
  color: var(--text-2);
}

.request {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-block: var(--size-2);
}

.actions {
  display: flex;
  gap: var(--size-2);
}

.empty-state {
  color: var(--text-2);
}
</style>
