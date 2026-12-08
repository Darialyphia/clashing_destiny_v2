<script setup lang="ts">
import UiButton from '@/ui/components/UiButton.vue';
import UiIconButton from '@/ui/components/UiIconButton.vue';
import type { FriendlyChallenges, Friends } from '@game/api';
import {
  useAcceptChallenge,
  useCancelChallenge,
  useDeclineChallenge,
  useIsBusy,
  useRemoveFriend,
  useSendChallenge
} from '../composables/useFriends';

const { friend, challenges } = defineProps<{
  friend: Friends[number];
  challenges: FriendlyChallenges | undefined;
}>();

const emit = defineEmits<{ openConversation: [] }>();

const isBusy = useIsBusy();

const incomingChallenge = computed(() =>
  challenges?.incoming.find(c => c.challenger.id === friend.id)
);
const outgoingChallenge = computed(() =>
  challenges?.outgoing.find(c => c.challenged.id === friend.id)
);

const { mutate: sendChallenge, isLoading: isSendingChallenge } =
  useSendChallenge();
const { mutate: cancelChallenge, isLoading: isCancellingChallenge } =
  useCancelChallenge();
const { mutate: acceptChallenge, isLoading: isAcceptingChallenge } =
  useAcceptChallenge();
const { mutate: declineChallenge, isLoading: isDecliningChallenge } =
  useDeclineChallenge();
const { mutate: removeFriend, isLoading: isRemoving } = useRemoveFriend();

const isConfirmingRemoval = ref(false);
</script>

<template>
  <li class="friend">
    <button class="friend-name" @click="emit('openConversation')">
      {{ friend.username }}
      <span v-if="friend.unreadMessagesCount > 0" class="chip">
        {{ friend.unreadMessagesCount }}
      </span>
    </button>

    <div v-if="isConfirmingRemoval" class="actions">
      <span class="text-0">Remove {{ friend.username }}?</span>
      <UiButton
        class="error-button"
        :is-loading="isRemoving"
        @click="removeFriend({ friendId: friend.id })"
      >
        Remove
      </UiButton>
      <UiButton class="ghost-button" @click="isConfirmingRemoval = false">
        Cancel
      </UiButton>
    </div>

    <div v-else class="actions">
      <template v-if="incomingChallenge">
        <UiButton
          class="primary-button"
          :disabled="isBusy"
          :title="isBusy ? 'You are in a lobby, matchmaking or a game' : ''"
          :is-loading="isAcceptingChallenge"
          @click="acceptChallenge({ challengeId: incomingChallenge.id })"
        >
          Accept
        </UiButton>
        <UiButton
          class="ghost-button"
          :is-loading="isDecliningChallenge"
          @click="declineChallenge({ challengeId: incomingChallenge.id })"
        >
          Decline
        </UiButton>
      </template>

      <UiButton
        v-else-if="outgoingChallenge"
        class="ghost-button"
        :is-loading="isCancellingChallenge"
        @click="cancelChallenge({ challengeId: outgoingChallenge.id })"
      >
        Cancel challenge
      </UiButton>

      <UiButton
        v-else
        class="primary-button"
        left-icon="fluent-emoji-high-contrast:crossed-swords"
        :disabled="isBusy"
        :title="isBusy ? 'You are in a lobby, matchmaking or a game' : ''"
        :is-loading="isSendingChallenge"
        @click="sendChallenge({ challengedUserId: friend.id })"
      >
        Challenge
      </UiButton>

      <UiIconButton
        icon="material-symbols:person-remove"
        class="ghost-error-button"
        aria-label="Remove friend"
        @click="isConfirmingRemoval = true"
      />
    </div>
  </li>
</template>

<style scoped lang="postcss">
.friend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--size-2);
  padding-block: var(--size-2);
  border-bottom: solid var(--border-size-1) var(--border-dimmed);
}

.friend-name {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  font-weight: var(--font-weight-6);
  &:hover {
    text-decoration: underline;
  }
}

.actions {
  display: flex;
  align-items: center;
  gap: var(--size-2);
}

.chip {
  padding-inline: var(--size-2);
  font-size: var(--font-size-00);
  background-color: var(--red-8);
  color: white;
  border-radius: var(--radius-round);
}
</style>
