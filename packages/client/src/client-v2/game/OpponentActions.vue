<script setup lang="ts">
import type { GameInfos } from '@game/api';
import {
  useAcceptFriendRequest,
  useBlockedPlayers,
  useFriends,
  usePendingFriendRequests,
  useSendFriendRequest
} from '@/friend/composables/useFriends';

/** After a game, next to the opponent's name. */
const { user } = defineProps<{ user: GameInfos['players'][number]['user'] }>();

const { data: friends } = useFriends();
const { data: requests } = usePendingFriendRequests();
const { data: blockedPlayers } = useBlockedPlayers();
const isStranger = computed(
  () =>
    !!friends.value &&
    !!blockedPlayers.value &&
    ![...friends.value, ...blockedPlayers.value].some(
      ({ id }) => id === user.id
    )
);
const request = computed(() =>
  requests.value?.find(({ sender }) => sender.id === user.id)
);

// the server doesn't tell which requests are waiting for an answer
const isRequested = ref(false);
const { mutate: sendRequest, isLoading: isSending } = useSendFriendRequest(
  () => {
    isRequested.value = true;
  }
);
const { mutate: accept, isLoading: isAccepting } = useAcceptFriendRequest();
</script>

<template>
  <RouterLink
    class="btn px-cut"
    :to="{ name: 'ClientV2Profile', params: { slug: user.slug } }"
  >
    Profile
  </RouterLink>
  <template v-if="isStranger">
    <button
      v-if="request"
      class="btn px-cut"
      :disabled="isAccepting"
      @click="accept({ friendRequestId: request.id })"
    >
      Accept friend request
    </button>
    <span v-else-if="isRequested" role="status">Friend request sent</span>
    <button
      v-else
      class="btn px-cut"
      :disabled="isSending"
      @click="sendRequest({ receiverUsername: user.username })"
    >
      Add friend
    </button>
  </template>
</template>
