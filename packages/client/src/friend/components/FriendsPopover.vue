<script setup lang="ts">
import { PopoverContent, PopoverPortal } from 'reka-ui';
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
import FancyButton from '@/ui/components/FancyButton.vue';

const {
  isOpened,
  side = 'top',
  conversationSide = 'right'
} = defineProps<{
  isOpened: boolean;
  side?: 'top' | 'bottom';
  /** where a conversation opens, next to the list */
  conversationSide?: 'left' | 'right';
}>();

const { data: friends } = useFriends();
const { data: requests } = usePendingFriendRequests();
const { data: challenges } = useFriendlyChallenges();

const { mutate: markRequestsAsSeen } = useMarkFriendRequestsAsSeen();
watch(
  [() => isOpened, requests],
  () => {
    if (!isOpened) return;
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
watch(
  () => isOpened,
  opened => {
    if (!opened) conversationFriendId.value = null;
  }
);

const username = ref('');
const { mutate: sendFriendRequest, isLoading: isSendingRequest } =
  useSendFriendRequest(() => {
    username.value = '';
  });

const { mutate: acceptRequest } = useAcceptFriendRequest();
const { mutate: declineRequest } = useDeclineFriendRequest();
</script>

<template>
  <PopoverPortal>
    <Transition appear>
      <PopoverContent
        v-if="isOpened"
        force-mount
        as-child
        :side="side"
        align="start"
        :side-offset="12"
        :collision-padding="16"
      >
        <div class="friends-popover">
          <div class="friends-list surface">
            <header>
              <h2>Your friends</h2>
              <span v-if="friends?.length" class="count">
                {{ friends.length }}
              </span>
            </header>

            <form
              class="add-friend"
              @submit.prevent="
                sendFriendRequest({ receiverUsername: username })
              "
            >
              <UiTextInput
                v-model="username"
                placeholder="Add a friend by username"
                class="flex-1"
              />
              <FancyButton
                class="primary-button"
                :disabled="!username.trim() || isSendingRequest"
                text="Add"
              />
            </form>

            <div class="sections fancy-scrollbar">
              <section v-if="requests?.length">
                <h3>Friend requests</h3>
                <ul>
                  <li
                    v-for="request in requests"
                    :key="request.id"
                    class="request"
                  >
                    <span class="request-name">
                      {{ request.sender.username }}
                    </span>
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
                <h3 v-if="requests?.length">Your friends</h3>
                <p v-if="!friends?.length" class="empty-state">
                  You haven't added any friends yet.
                  <br />
                  Add one by username above.
                </p>
                <ul v-else>
                  <FriendListItem
                    v-for="friend in friends"
                    :key="friend.id"
                    :friend="friend"
                    :challenges="challenges"
                    :is-active="friend.id === conversationFriendId"
                    @open-conversation="
                      conversationFriendId =
                        conversationFriendId === friend.id ? null : friend.id
                    "
                  />
                </ul>
              </section>
            </div>
          </div>

          <Transition name="conversation">
            <div
              v-if="conversationFriend"
              :key="conversationFriend.id"
              class="conversation-panel surface"
              :class="`is-${conversationSide}`"
            >
              <FriendConversation
                :friend="conversationFriend"
                @close="conversationFriendId = null"
              />
            </div>
          </Transition>
        </div>
      </PopoverContent>
    </Transition>
  </PopoverPortal>
</template>

<style scoped lang="postcss">
.friends-popover {
  position: relative;
  z-index: 10;
  &:focus,
  &:focus-visible {
    outline: none;
  }

  &:is(.v-enter-active, .v-leave-active) {
    transition:
      opacity 0.2s,
      transform 0.2s var(--ease-out-3);
  }
  &:is(.v-enter-from, .v-leave-to) {
    opacity: 0;
    transform: translateY(var(--size-3));
  }
}

.friends-list {
  width: 26rem;
  min-height: 28rem;
  max-height: calc(100dvh - 10rem);
  display: flex;
  flex-direction: column;
  gap: var(--size-4);
}

h2 {
  font-size: var(--font-size-1);
  font-weight: var(--font-weight-4);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #d1b07d;
}
header {
  display: flex;
  align-items: center;
  gap: var(--size-2);
}

.count {
  padding-inline: var(--size-2);
  border-radius: var(--radius-round);
  background: hsl(var(--color-primary-hsl) / 0.2);
  color: var(--primary);
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-6);
}

.add-friend {
  display: flex;
  gap: var(--size-2);
  align-items: center;
}

.sections {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--size-4);
  margin-inline: calc(-1 * var(--size-2));
  padding-inline: var(--size-2);
}

h3 {
  margin-bottom: var(--size-1);
  color: var(--text-2);
  font-size: var(--font-size-0);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.request {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-2);
  border-radius: var(--radius-2);
  background: hsl(var(--color-primary-hsl) / 0.08);
}

.request-name {
  font-weight: var(--font-weight-6);
}

.actions {
  display: flex;
  gap: var(--size-2);
}

.sections > section:last-child {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.empty-state {
  margin-block: auto;
  padding-block: var(--size-8);
  color: var(--text-2);
  text-align: center;
}

.conversation-panel {
  position: absolute;
  top: 0;
  bottom: 0;
  &.is-right {
    left: calc(100% + var(--size-3));
  }
  &.is-left {
    right: calc(100% + var(--size-3));
  }
  width: 26rem;
  display: flex;
  flex-direction: column;

  &:is(.conversation-enter-active, .conversation-leave-active) {
    transition:
      opacity 0.2s,
      transform 0.2s var(--ease-out-3);
  }
  &:is(.conversation-enter-from, .conversation-leave-to) {
    opacity: 0;
    transform: translateX(calc(-1 * var(--size-4)));
  }
}
</style>
