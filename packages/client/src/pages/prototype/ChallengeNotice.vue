<script setup lang="ts">
import { assets } from '@/assets';
import { centerOf, usePrototype } from './usePrototype';

/** Someone wants to play: it stays in front of every screen until it is answered. */
const { social, fx, playSound } = usePrototype();
const { received } = social;

const portrait = useTemplateRef('portrait');
const ENTER_MS = 260;
watch(received, friend => {
  if (!friend) return;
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
});

const accept = () => {
  if (!received.value) return;
  playSound('sfx_unit_deploy');
  social.acceptChallenge(received.value.name);
};
const decline = () => {
  if (!received.value) return;
  playSound('cancel-interaction');
  social.cancelChallenge(received.value.name);
};
</script>

<template>
  <Transition name="notice">
    <section
      v-if="received"
      class="challenge-notice"
      role="alertdialog"
      :aria-label="`${received.name} challenges you`"
    >
      <i class="px-frame px-cut" />
      <img
        ref="portrait"
        :src="assets[`avatars/${received.avatar}`].path"
        alt=""
      />
      <p>
        <strong>{{ received.name }}</strong>
        challenges you!
      </p>
      <button class="btn is-main px-cut" @click="accept">
        <span class="i-mdi-sword-cross" />
        Accept
      </button>
      <button class="btn px-cut" @click="decline">Decline</button>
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
