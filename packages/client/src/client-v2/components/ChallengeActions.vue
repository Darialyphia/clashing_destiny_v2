<script setup lang="ts">
import {
  useFriendChallenge,
  type Friend
} from '../composables/useFriendChallenge';
import { useStage } from '../composables/useStage';

/** What can be played with a friend right now: a challenge to send, take back or answer, or a game to watch. */
const { friend } = defineProps<{ friend: Friend }>();

const { playSound } = useStage();
const {
  received,
  sent,
  isBusy,
  obstacle,
  isWaiting,
  challenge,
  takeBack,
  accept,
  decline
} = useFriendChallenge(() => friend);

const onChallenge = () => {
  challenge();
  playSound('sfx_ui_yourturn_1');
};
const onTakeBack = () => {
  takeBack();
  playSound('cancel-interaction');
};
const onDecline = () => {
  decline();
  playSound('cancel-interaction');
};
</script>

<template>
  <template v-if="received">
    <button
      class="btn is-main px-cut"
      :disabled="!!obstacle || isWaiting"
      :title="obstacle ?? undefined"
      @click="accept"
    >
      Accept
    </button>
    <button class="btn px-cut" :disabled="isWaiting" @click="onDecline">
      Decline
    </button>
  </template>
  <button
    v-else-if="sent"
    class="btn px-cut"
    :aria-label="`Take back the challenge sent to ${friend.username}`"
    :disabled="isWaiting"
    @click="onTakeBack"
  >
    Cancel
  </button>
  <template v-else-if="friend.spectatableGameId">
    <button v-if="isBusy" class="btn px-cut" disabled :title="obstacle!">
      <span class="i-mdi-eye" />
      Watch
    </button>
    <!-- from this friend's side -->
    <RouterLink
      v-else
      class="btn px-cut"
      :title="`Watch ${friend.username}’s game`"
      :to="{
        name: 'ClientV2Watch',
        params: { id: friend.spectatableGameId },
        query: { player: friend.id }
      }"
    >
      <span class="i-mdi-eye" />
      Watch
    </RouterLink>
  </template>
  <button
    v-else-if="friend.isOnline"
    class="btn px-cut"
    :disabled="!!obstacle || isWaiting"
    :title="obstacle ?? `Challenge ${friend.username}`"
    @click="onChallenge"
  >
    <span class="i-mdi-sword-cross" />
    Challenge
  </button>
</template>
