<script setup lang="ts">
import '@/client-v2/client-v2.css';
import { useTimeoutFn } from '@vueuse/core';
import FancyButton from '@/ui/components/FancyButton.vue';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import { useAppUpdate, type AppUpdateStatus } from './useAppUpdate';

const {
  status,
  downloadProgress,
  notice,
  shouldRenderApp,
  applyUpdate,
  dismissNotice
} = useAppUpdate();

const downloadPercent = computed(() =>
  status.value === 'downloading' && downloadProgress.value !== null
    ? Math.round(downloadProgress.value * 100)
    : null
);

const SCREEN_TEXTS: Record<
  Exclude<AppUpdateStatus, 'ready'>,
  { title: string; description?: string }
> = {
  checking: {
    title: 'Checking for updates'
  },
  downloading: {
    title: 'Downloading update',
    description: 'The game will restart on its own once it is ready.'
  },
  restarting: {
    title: 'Installing update'
  },
  'waiting-for-deploy': {
    title: 'Update in progress',
    description:
      'A new version of the game is being rolled out. This screen will close on its own once it is ready.'
  }
};
const screenTexts = computed(() =>
  status.value === 'ready' ? null : SCREEN_TEXTS[status.value]
);

// Every step resolves on its own, but a network that hangs can leave one
// stuck: after a while without progress, offer a way out.
const STUCK_DELAY_MS = 20_000;
const isStuck = ref(false);
const stuckTimer = useTimeoutFn(
  () => {
    isStuck.value = true;
  },
  STUCK_DELAY_MS,
  { immediate: false }
);
watch(
  [status, downloadPercent],
  ([newStatus]) => {
    isStuck.value = false;
    stuckTimer.stop();
    if (newStatus !== 'ready') stuckTimer.start();
  },
  { immediate: true }
);
const canReload = computed(
  () => status.value === 'waiting-for-deploy' || isStuck.value
);

const reload = () => {
  window.location.reload();
};
</script>

<template>
  <slot v-if="shouldRenderApp" />

  <Transition name="app-update-screen">
    <div
      v-if="screenTexts"
      class="app-update-screen"
      :class="status"
      role="alert"
      aria-live="polite"
    >
      <div class="content">
        <UiSpinner size="8" />
        <p class="title">{{ screenTexts.title }}</p>
        <div
          v-if="downloadPercent !== null"
          class="progress"
          role="progressbar"
          aria-label="Update download"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="downloadPercent"
        >
          <div class="progress-bar">
            <div
              class="progress-fill"
              :style="{ width: `${downloadPercent}%` }"
            />
          </div>
          <span class="progress-label">{{ downloadPercent }}%</span>
        </div>
        <p v-if="screenTexts.description" class="description">
          {{ screenTexts.description }}
        </p>
        <FancyButton v-if="canReload" text="Reload" @click="reload" />
      </div>
    </div>
  </Transition>

  <Transition name="app-update-notice">
    <section
      v-if="notice"
      class="client-v2 app-update-notice"
      role="status"
      aria-labelledby="app-update-notice-title"
    >
      <i class="px-frame px-cut" />
      <img src="/icon/logo-192x192.png" alt="" />
      <div class="texts">
        <h2 id="app-update-notice-title">Update available</h2>
        <p v-if="notice === 'update-available'">
          Restart the game to play the new version.
        </p>
        <p v-else>It will be installed when you leave this game.</p>
      </div>
      <footer>
        <template v-if="notice === 'update-available'">
          <button class="btn is-main px-cut" @click="applyUpdate">
            Restart
          </button>
          <button class="btn px-cut" @click="dismissNotice">Later</button>
        </template>
        <button v-else class="btn px-cut" @click="dismissNotice">OK</button>
      </footer>
    </section>
  </Transition>
</template>

<style scoped lang="postcss">
.app-update-screen {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-content: center;
  padding: var(--size-4);
  background-color: var(--surface-1);
}

.content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-3);
  text-align: center;
  color: var(--primary);
}

/* The startup check is usually over in a blink: only show it if it drags on. */
.checking .content {
  animation: fade-in 0.3s 0.8s both;
}

.title {
  font-family: 'Cinzel Decorative', serif;
  font-size: var(--font-size-5);
  font-weight: var(--font-weight-7);
}

.description {
  max-width: var(--size-content-2);
  color: var(--text-2);
}

.progress {
  display: flex;
  align-items: center;
  gap: var(--size-3);
  width: min(100%, 22rem);
}

.progress-bar {
  flex-grow: 1;
  height: var(--size-2);
  overflow: hidden;
  border: solid 1px var(--border);
  border-radius: var(--radius-pill);
  background-color: var(--surface-3);
}

.progress-fill {
  height: 100%;
  background-color: var(--primary);
  transition: width 0.2s var(--ease-2);
}

.progress-label {
  min-width: 4ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

/* sizes are in px: rem depends on the page that is open */
.app-update-notice {
  --step: 4px;
  --frame-line: linear-gradient(var(--gold), var(--bronze));
  inset: calc(12px + env(safe-area-inset-top)) auto auto 50%;
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 16px;
  width: max-content;
  max-width: calc(100vw - 24px);
  padding: 14px 20px 14px 16px;
  overflow: visible;
  background: none;
  font-size: 15px;
  translate: -50% 0;
  isolation: isolate;
  filter: drop-shadow(0 6px 12px rgb(0 0 0 / 0.6));

  .px-frame::before {
    inset: 3px;
  }
  img {
    width: 52px;
  }
  h2 {
    font-size: 24px;
    color: var(--gold);
  }
  p {
    margin-top: 4px;
    font-size: 1em;
    color: var(--soft);
  }
  footer {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
    margin-left: 8px;
  }

  /* phones */
  @media (max-height: 500px) {
    gap: 12px;
    padding: 8px 14px 8px 12px;
    font-size: 13px;
    img {
      width: 38px;
    }
    h2 {
      font-size: 19px;
    }
    p {
      margin-top: 2px;
    }
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

.app-update-screen-leave-active {
  transition: opacity 0.3s var(--ease-2);
}
.app-update-notice-enter-active,
.app-update-notice-leave-active {
  transition:
    opacity 0.3s var(--ease-2),
    translate 0.4s var(--ease-out-3);
}
.app-update-notice-enter-from,
.app-update-notice-leave-to {
  translate: -50% calc(-100% - 24px);
}

.app-update-screen-leave-to,
.app-update-notice-enter-from,
.app-update-notice-leave-to {
  opacity: 0;
}
</style>
