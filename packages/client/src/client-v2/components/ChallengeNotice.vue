<script setup lang="ts">
import {
  useAcceptChallenge,
  useDeclineChallenge,
  useFriendlyChallenges,
  useIsBusy
} from '@/friend/composables/useFriends';
import { avatarOf } from '../avatars';
import { centerOf, useStage } from '../composables/useStage';

/** Someone wants to play: it stays in front of every page until it is answered. */
const { fx, playSound } = useStage();
const { data: challenges } = useFriendlyChallenges();
const isBusy = useIsBusy();
// held back while the player can't take part, and shown again once they can
const received = computed(() =>
  isBusy.value ? undefined : challenges.value?.incoming[0]
);

const portrait = useTemplateRef('portrait');
const ENTER_MS = 260;
watch(
  () => received.value?.id,
  id => {
    if (!id) return;
    playSound('sfx_ui_yourturn');
    setTimeout(() => {
      if (!portrait.value) return;
      fx.value.burst({
        ...centerOf(portrait.value),
        colors: ['#ffffff', '#f0d29a', '#ee6aa8'],
        count: 45,
        power: 1.2,
        lift: 0.6
      });
    }, ENTER_MS);
  },
  { immediate: true }
);

const { mutate: accept, isLoading: isAccepting } = useAcceptChallenge();
const { mutate: decline, isLoading: isDeclining } = useDeclineChallenge();
const isAnswering = computed(() => isAccepting.value || isDeclining.value);
const onAccept = () => {
  if (!received.value) return;
  playSound('sfx_unit_deploy');
  accept({ challengeId: received.value.id });
};
const onDecline = () => {
  if (!received.value) return;
  playSound('cancel-interaction');
  decline({ challengeId: received.value.id });
};
</script>

<template>
  <Transition name="notice">
    <section
      v-if="received"
      :key="received.id"
      class="challenge-notice"
      role="alertdialog"
      :aria-label="`${received.challenger.username} challenges you`"
    >
      <i class="px-frame px-cut" />
      <img
        ref="portrait"
        :src="avatarOf(received.challenger.username)"
        alt=""
      />
      <p>
        <strong>{{ received.challenger.username }}</strong>
        challenges you!
      </p>
      <button
        class="btn is-main px-cut"
        :disabled="isAnswering"
        @click="onAccept"
      >
        <span class="i-mdi-sword-cross" />
        Accept
      </button>
      <button class="btn px-cut" :disabled="isAnswering" @click="onDecline">
        Decline
      </button>
    </section>
  </Transition>
</template>

<style scoped lang="postcss">
.challenge-notice {
  position: absolute;
  z-index: 40;
  left: 50%;
  bottom: 2.75rem;
  translate: -50%;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  height: 6rem;
  padding: 0 1.6rem 0 9rem;
  font-size: 1.2rem;
  white-space: nowrap;
  filter: drop-shadow(0 1rem 1.6rem rgb(from var(--ink) r g b / 0.8));
}
/* sticks out of the panel, like the art of the home tiles */
img {
  position: absolute;
  left: 1rem;
  bottom: 0.4rem;
  width: 7.4rem;
  transform-origin: 50% 100%;
  animation: call 1.4s ease-in-out infinite;
}
@keyframes call {
  0%,
  60%,
  100% {
    rotate: 0deg;
  }
  68%,
  84% {
    rotate: -4deg;
  }
  76%,
  92% {
    rotate: 4deg;
  }
}
p {
  margin-right: 0.8rem;
  strong {
    display: block;
    font: 800 2.1rem/1 var(--display);
  }
}
.notice-enter-active {
  transition:
    opacity 0.12s,
    translate 0.7s var(--spring);
}
.notice-leave-active {
  transition:
    opacity 0.12s,
    translate 0.18s ease-in;
}
.notice-enter-from,
.notice-leave-to {
  opacity: 0;
  translate: -50% 9rem;
}
</style>
