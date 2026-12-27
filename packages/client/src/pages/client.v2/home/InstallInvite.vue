<script setup lang="ts">
import { useInstallAction } from '@/client-v2/composables/useInstallAction';
import { useInstall } from '@/shared/composables/useInstall';

/** Suggests to install the game, under the button of the top bar that does it at any time. */
const { method, dismissInvite } = useInstall();
const install = useInstallAction();

const onInstall = () => {
  install();
  // whatever they do next, they know about it now
  dismissInvite();
};
</script>

<template>
  <section
    class="install-invite"
    data-in="right"
    style="--i: 1"
    aria-labelledby="install-invite-title"
  >
    <i class="px-frame px-cut" />
    <img src="/icon/logo-192x192.png" alt="" />
    <h2 id="install-invite-title">Play fullscreen</h2>
    <p>Install the game to start it straight from your home screen.</p>
    <footer>
      <button class="btn is-main px-cut" @click="onInstall">
        {{ method === 'prompt' ? 'Install' : 'Show me how' }}
      </button>
      <button class="btn px-cut" @click="dismissInvite">Not now</button>
    </footer>
  </section>
</template>

<style scoped lang="postcss">
.install-invite {
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  position: absolute;
  right: 3rem;
  top: 7.5rem;
  width: 27rem;
  padding: 1.4rem 1.5rem 1.5rem;
  isolation: isolate;
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 1.2rem;
  align-items: center;
}
img {
  grid-row: span 2;
  width: 6rem;
}
h2 {
  font-size: 2.1rem;
}
p {
  font-size: 1.25rem;
  color: var(--soft);
}
footer {
  grid-column: 1 / -1;
  display: flex;
  gap: 0.7rem;
  margin-top: 1.2rem;
  font-size: 1.3rem;
}
</style>
