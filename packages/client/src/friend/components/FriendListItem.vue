<script setup lang="ts">
import UiButton from '@/ui/components/UiButton.vue';
import UiIconButton from '@/ui/components/UiIconButton.vue';
import UiSimpleTooltip from '@/ui/components/UiSimpleTooltip.vue';
import type { FriendlyChallenges, Friends, GameId } from '@game/api';
import {
  useAcceptChallenge,
  useCancelChallenge,
  useDeclineChallenge,
  useIsBusy,
  useRemoveFriend,
  useSendChallenge
} from '../composables/useFriends';

const { friend, challenges, isActive } = defineProps<{
  friend: Friends[number];
  challenges: FriendlyChallenges | undefined;
  isActive: boolean;
}>();

const emit = defineEmits<{ openConversation: [] }>();

const router = useRouter();
const spectate = (gameId: GameId) => {
  router.push({
    name: 'WatchGame',
    params: { id: gameId },
    // watch the game from this friend's side
    query: { player: friend.id }
  });
};

const isBusy = useIsBusy();
const BUSY_REASON = 'You are in a lobby, matchmaking or a game';

// why a challenge with this friend can't start right now, if it can't
const unavailableReason = computed(() => {
  if (isBusy.value) return BUSY_REASON;
  if (friend.isInGame) return `${friend.username} is in a game`;
  return null;
});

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
  <li class="friend" :class="{ 'is-active': isActive }">
    <div class="friend-name" :class="{ 'is-offline': !friend.isOnline }">
      <span class="avatar">
        {{ friend.username.charAt(0) }}
        <span
          v-if="friend.isOnline"
          class="online-dot"
          role="img"
          aria-label="Online"
          title="Online"
        />
      </span>
      <div class="name-and-status">
        <RouterLink
          :to="{ name: 'Profile', params: { slug: friend.slug } }"
          class="truncate profile-link"
          :title="`See ${friend.username}'s profile`"
        >
          {{ friend.username }}
        </RouterLink>
        <span v-if="friend.isInGame" class="status">In a game</span>
      </div>
    </div>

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
          :disabled="!!unavailableReason"
          :title="unavailableReason ?? ''"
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

      <UiSimpleTooltip v-else-if="outgoingChallenge">
        <template #trigger>
          <UiIconButton
            icon="fluent-emoji-high-contrast:crossed-swords"
            class="primary-button challenge-pending"
            aria-label="Cancel challenge"
            :is-loading="isCancellingChallenge"
            @click="cancelChallenge({ challengeId: outgoingChallenge.id })"
          />
        </template>
        Challenge sent. Click to cancel it.
      </UiSimpleTooltip>

      <UiSimpleTooltip v-else>
        <template #trigger>
          <!-- a disabled button gets no pointer events, the wrapper keeps the tooltip working -->
          <span class="tooltip-trigger">
            <UiIconButton
              icon="fluent-emoji-high-contrast:crossed-swords"
              class="ghost-button"
              aria-label="Challenge"
              :disabled="!!unavailableReason"
              :is-loading="isSendingChallenge"
              @click="sendChallenge({ challengedUserId: friend.id })"
            />
          </span>
        </template>
        {{ unavailableReason ?? `Challenge ${friend.username}` }}
      </UiSimpleTooltip>

      <UiSimpleTooltip v-if="friend.spectatableGameId">
        <template #trigger>
          <span class="tooltip-trigger">
            <UiIconButton
              icon="material-symbols:visibility-rounded"
              class="ghost-button"
              aria-label="Spectate"
              :disabled="isBusy"
              @click="spectate(friend.spectatableGameId)"
            />
          </span>
        </template>
        {{ isBusy ? BUSY_REASON : `Spectate ${friend.username}'s game` }}
      </UiSimpleTooltip>

      <UiSimpleTooltip>
        <template #trigger>
          <span class="tooltip-trigger">
            <UiIconButton
              icon="material-symbols:chat-bubble-rounded"
              class="ghost-button"
              :class="{ 'is-pressed': isActive }"
              aria-label="Open conversation"
              :aria-pressed="isActive"
              @click="emit('openConversation')"
            />
            <span v-if="friend.unreadMessagesCount > 0" class="chip">
              {{ friend.unreadMessagesCount }}
            </span>
          </span>
        </template>
        {{ isActive ? 'Close conversation' : 'Open conversation' }}
      </UiSimpleTooltip>

      <UiSimpleTooltip>
        <template #trigger>
          <UiIconButton
            icon="material-symbols:person-remove"
            class="ghost-error-button"
            aria-label="Remove friend"
            @click="isConfirmingRemoval = true"
          />
        </template>
        Remove friend
      </UiSimpleTooltip>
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
  padding: var(--size-2);
  border-radius: var(--radius-2);
  border: solid var(--border-size-1) transparent;
  transition: background-color 0.15s;
  &:hover {
    background: hsl(var(--color-primary-hsl) / 0.08);
  }
  &.is-active {
    background: hsl(var(--color-primary-hsl) / 0.15);
    border-color: var(--border-dimmed);
  }
}

.friend-name {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--size-2);
  font-weight: var(--font-weight-6);
  transition: opacity 0.15s;
  &.is-offline {
    opacity: 0.6;
  }
}

.name-and-status {
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.status {
  color: var(--primary);
  font-size: var(--font-size-00);
  font-weight: var(--font-weight-4);
}

.profile-link:hover {
  color: var(--primary);
  text-decoration: underline;
}

.avatar {
  flex-shrink: 0;
  display: grid;
  place-content: center;
  width: var(--size-7);
  aspect-ratio: 1;
  border-radius: var(--radius-round);
  border: solid var(--border-size-1) var(--border);
  background: hsl(var(--color-primary-hsl) / 0.15);
  color: var(--primary);
  text-transform: uppercase;
  position: relative;
}

.online-dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 10px;
  aspect-ratio: 1;
  border-radius: var(--radius-round);
  background: var(--green-5);
  /* separates the dot from the avatar border */
  box-shadow: 0 0 0 2px var(--surface-1);
}

.actions {
  display: flex;
  align-items: center;
  gap: var(--size-1);
}

.tooltip-trigger {
  position: relative;
  display: inline-flex;
}

.is-pressed {
  --ui-button-bg: hsl(var(--color-primary-hsl) / 0.25);
}

.challenge-pending {
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.6;
  }
}

.chip {
  position: absolute;
  top: -4px;
  right: -4px;
  pointer-events: none;
  padding-inline: var(--size-1);
  min-width: 1.4em;
  text-align: center;
  font-size: var(--font-size-00);
  background-color: var(--red-8);
  color: white;
  border-radius: var(--radius-round);
}
</style>
