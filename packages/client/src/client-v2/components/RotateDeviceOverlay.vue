<script setup lang="ts">
import '../client-v2.css';
import { canForceLandscape, forceLandscape } from '@/shared/landscape-lock';

// the website can be read in portrait, everything else is the game
const WEBSITE_ROUTES = ['Home', 'PrivacyPolicy', 'HowToPlayPublic'];
const route = useRoute();
const isInGame = computed(
  () => !!route.name && !WEBSITE_ROUTES.includes(route.name)
);

const canForce = ref(canForceLandscape());
const force = async () => {
  canForce.value = await forceLandscape();
};
</script>

<template>
  <!-- only displayed on touch devices held in portrait, see the media query -->
  <div v-if="isInGame" class="client-v2 rotate-device-overlay" role="alert">
    <div class="device" aria-hidden="true" />
    <p class="title">Rotate your device</p>
    <p class="reason">Duelyst Dominion is played in landscape.</p>
    <p class="hint">
      Screen not turning? Make sure your device's portrait orientation lock is
      off.
    </p>
    <button v-if="canForce" class="btn is-main px-cut force" @click="force">
      Play in landscape
    </button>
  </div>
</template>

<style scoped lang="postcss">
/* sizes are in px: rem is scaled down to fit the screens in the window */
.rotate-device-overlay {
  display: none;
  --step: 4px;

  /* above everything, the update screen and the notifications included */
  z-index: 1200;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 32px;
  touch-action: none;
  text-align: center;
  font-size: 18px;
  line-height: 1.4;

  @media (orientation: portrait) and (pointer: coarse) {
    display: flex;
  }
}

.title {
  font-family: var(--display);
  font-size: 36px;
  font-weight: 700;
  line-height: 1;
  color: var(--gold);
}

.reason {
  font-size: 18px;
}

.hint {
  max-width: 340px;
  font-size: 16px;
  color: var(--mute);
}

.force {
  margin-top: 16px;
  font-size: 18px;
}

.device {
  position: relative;
  width: 72px;
  height: 128px;
  margin-bottom: 16px;
  border: solid 4px var(--gold);
  border-radius: 12px;
  rotate: -90deg;
  animation: rotate-device 2.8s var(--ease-in-out-3) infinite;

  &::after {
    content: '';
    position: absolute;
    bottom: 6px;
    left: 50%;
    width: 24px;
    height: 4px;
    border-radius: 2px;
    background-color: var(--gold);
    translate: -50% 0;
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
}

@keyframes rotate-device {
  0%,
  20% {
    rotate: 0deg;
  }
  55%,
  100% {
    rotate: -90deg;
  }
}
</style>
