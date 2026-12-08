<script setup lang="ts">
import { useAuth } from '@/auth/composables/useAuth';
import { useCurrentGameRedirect, useMe } from '@/auth/composables/useMe';
import PlayerMatchmakingStatus from '@/player/components/PlayerMatchmakingStatus.vue';
import ClientParallaxBackground from './ClientParallaxBackground.vue';
import { provideUserSettings } from '@/shared/composables/useUserSettings.js';
import FriendsButton from '@/friend/components/FriendsButton.vue';
import { useFriendlyChallengeNotifications } from '@/friend/composables/useFriendlyChallengeNotifications';
import OnboardingOverlay from '@/tutorial/onboarding/OnboardingOverlay.vue';
import { useCheckIn } from '@/player/composables/useCheckIn';

definePage({
  name: 'Client',
  meta: {
    requiresAuth: true
  }
});

const auth = useAuth();
const { error } = useMe();
watch(error, err => {
  if (err) {
    auth.sessionId.value = null;
  }
});

provideUserSettings();
useCurrentGameRedirect();
useFriendlyChallengeNotifications();
useCheckIn();

const route = useRoute();
const FRIENDS_HIDDEN_ROUTES = ['Lobby', 'CurrentGame', 'WatchGame', 'Sandbox'];
const isFriendsButtonVisible = computed(
  () => !FRIENDS_HIDDEN_ROUTES.includes(route.name as string)
);

// the tutorial screens stay reachable while onboarding missions remain,
// and the overlay never covers a game or lobby the player is already in
const ONBOARDING_ALLOWED_ROUTES = [
  'TutorialHome',
  'HowToPlay',
  'CurrentGame',
  'Lobby',
  'WatchGame'
];
const isOnboardingOverlayEnabled = computed(
  () => !ONBOARDING_ALLOWED_ROUTES.includes(route.name as string)
);
</script>

<template>
  <ClientParallaxBackground>
    <router-view v-slot="{ Component, route }">
      <div class="page-wrapper" :class="route.meta.wrapperClass">
        <Transition mode="out-in">
          <div :key="route.path">
            <component :is="Component" />
          </div>
        </Transition>
      </div>
    </router-view>

    <div class="absolute bottom-4 left-4">
      <PlayerMatchmakingStatus />
    </div>

    <Transition>
      <FriendsButton v-if="isFriendsButtonVisible" class="friends-button" />
    </Transition>

    <OnboardingOverlay v-if="isOnboardingOverlayEnabled" />
  </ClientParallaxBackground>
</template>

<style scoped lang="postcss">
.page-wrapper {
  position: absolute;
  height: 100dvh;
  width: 100vw;
  overflow-y: hidden;
  transition:
    backdrop-filter 0.75s var(--ease-3),
    opacity 0.75s var(--ease-3);
}

.friends-button {
  position: absolute;
  bottom: var(--size-9);
  right: var(--size-9);
}

.page-blur {
  backdrop-filter: blur(25px) brightness(0.8);
  transition:
    backdrop-filter 0.75s var(--ease-3),
    opacity 0.75s var(--ease-3);
}
</style>
