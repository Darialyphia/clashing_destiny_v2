import { useLocalStorage, useMediaQuery } from '@vueuse/core';

// Chrome's own event, not in TypeScript's DOM types
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

/**
 * How the game can be installed on this device:
 * - `prompt`: the browser asks
 * - `ios`: only by hand, from the share menu
 * - `other-browser`: not from the browser of another app, like the one links open in
 */
export type InstallMethod = 'prompt' | 'ios' | 'other-browser';

const DAY_MS = 24 * 60 * 60 * 1000;
const SNOOZE_MS = 14 * DAY_MS;
const MAX_DISMISSALS = 3;

const { userAgent, maxTouchPoints } = navigator;
const isIos =
  /iPhone|iPad|iPod/.test(userAgent) ||
  // iPads say that they are Macs, which have no touch screen
  (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
const isInOtherApp =
  /FBAN|FBAV|Instagram|Discord|Line\/|GSA\/|; wv\)/.test(userAgent) ||
  // every browser of iOS says Safari, the web views of the apps don't
  (isIos && !/Safari\//.test(userAgent));

const isInstalled = ref(
  !!(navigator as { standalone?: boolean }).standalone ||
    window.matchMedia(
      '(display-mode: standalone), (display-mode: window-controls-overlay)'
    ).matches
);
const promptEvent = shallowRef<BeforeInstallPromptEvent | null>(null);
const isTouchDevice = useMediaQuery('(pointer: coarse)');

const invite = useLocalStorage('install-invite', {
  /** the player had a good moment with the game: it can be suggested to them */
  isEarned: false,
  dismissals: 0,
  dismissedAt: 0
});

/** To call as the app starts: the browser only says once that it can install the game, maybe before any screen is there. */
export const listenToInstallPrompt = () => {
  window.addEventListener('beforeinstallprompt', event => {
    // no banner of the browser on top of our own
    event.preventDefault();
    promptEvent.value = event as BeforeInstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    isInstalled.value = true;
    promptEvent.value = null;
  });
};

/** To call when the player won something: the next time they are home, the game suggests to install it. */
export const earnInstallInvite = () => {
  invite.value.isEarned = true;
};

const method = computed<InstallMethod | null>(() => {
  if (isInstalled.value || !isTouchDevice.value) return null;
  if (promptEvent.value) return 'prompt';
  if (isInOtherApp) return 'other-browser';
  return isIos ? 'ios' : null;
});

const isInviteVisible = computed(() => {
  const { isEarned, dismissals, dismissedAt } = invite.value;
  return (
    !!method.value &&
    isEarned &&
    dismissals < MAX_DISMISSALS &&
    Date.now() - dismissedAt > SNOOZE_MS
  );
});

const dismissInvite = () => {
  invite.value.dismissals++;
  invite.value.dismissedAt = Date.now();
};

/** Has to come from a tap. The event only works once: the browser sends another one if it can still be installed. */
const prompt = async () => {
  const event = promptEvent.value;
  if (!event) return;
  promptEvent.value = null;
  await event.prompt();
};

export const useInstall = () => ({
  /** null when there is nothing to offer: installed already, on a computer, or not supported */
  method,
  isInviteVisible,
  dismissInvite,
  prompt
});
