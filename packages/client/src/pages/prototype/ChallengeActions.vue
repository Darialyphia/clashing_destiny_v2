<script setup lang="ts">
import { BUSY_REASON } from './prototypeSocial';
import { findPlayer } from './prototypePlayers';
import { usePrototype } from './usePrototype';

/** What can be played with a friend right now: a challenge to send, take back or answer, or a game to watch. */
const { name } = defineProps<{ name: string }>();

const { social, isBusy, watchGame, playSound } = usePrototype();
const friend = computed(() => social.friendNamed(name));

const send = () => {
  social.challenge(name);
  playSound('sfx_ui_yourturn_1');
};
const decline = () => {
  social.cancelChallenge(name);
  playSound('cancel-interaction');
};
const watchThem = (opponent: string) =>
  watchGame(name, opponent, [
    findPlayer(name)!.favorite,
    findPlayer(opponent)!.favorite
  ]);
</script>

<template>
  <template v-if="friend?.challenge === 'received'">
    <button
      class="btn is-main px-cut"
      :disabled="isBusy"
      :title="isBusy ? BUSY_REASON : undefined"
      @click="social.acceptChallenge(name)"
    >
      Accept
    </button>
    <button class="btn px-cut" @click="decline">Decline</button>
  </template>
  <button
    v-else-if="friend?.challenge === 'sent'"
    class="btn px-cut"
    :aria-label="`Take back the challenge sent to ${name}`"
    @click="decline"
  >
    Cancel
  </button>
  <button
    v-else-if="friend?.opponent"
    class="btn px-cut"
    :disabled="isBusy"
    :title="isBusy ? BUSY_REASON : `Watch ${name} against ${friend.opponent}`"
    @click="watchThem(friend.opponent)"
  >
    <span class="i-mdi-eye" />
    Watch
  </button>
  <button
    v-else-if="friend && friend.status !== 'offline'"
    class="btn px-cut"
    :disabled="isBusy"
    :title="isBusy ? BUSY_REASON : `Challenge ${name}`"
    @click="send"
  >
    <span class="i-mdi-sword-cross" />
    Challenge
  </button>
</template>
