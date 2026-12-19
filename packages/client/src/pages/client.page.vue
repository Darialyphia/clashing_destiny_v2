<script setup lang="ts">
import { useAuth } from '@/auth/composables/useAuth';
import { useCurrentGameRedirect, useMe } from '@/auth/composables/useMe';
import PlayerMatchmakingStatus from '@/player/components/PlayerMatchmakingStatus.vue';
import ClientParallaxBackground from './ClientParallaxBackground.vue';
import OverworldBackground from '@/overworld/components/OverworldBackground.vue';
import { useHomeVariant } from '@/overworld/useHomeVariant';
import { provideOverworld } from '@/overworld/useOverworld';
import { provideUserSettings } from '@/shared/composables/useUserSettings.js';
import FriendsButton from '@/friend/components/FriendsButton.vue';
import { useFriendlyChallengeNotifications } from '@/friend/composables/useFriendlyChallengeNotifications';
import OnboardingOverlay from '@/tutorial/onboarding/OnboardingOverlay.vue';
import { useCheckIn } from '@/player/composables/useCheckIn';
import { usePresenceHeartbeat } from '@/presence/composables/usePresence';
import { ONLINE_ROOM_ID } from '@game/api';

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
// shows the player as online to their friends
usePresenceHeartbeat(ONLINE_ROOM_ID);

const homeVariant = useHomeVariant();
provideOverworld();

const route = useRoute();
const FRIENDS_HIDDEN_ROUTES = [
  'Lobby',
  'CurrentGame',
  'WatchGame',
  'WatchAI',
  'Sandbox'
];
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
  <div class="client-layout" :class="`home-${homeVariant}`">
    <OverworldBackground v-if="homeVariant === 'overworld'" />
    <ClientParallaxBackground v-else />

    <router-view v-slot="{ Component, route }">
      <div class="page-wrapper" :class="route.meta.wrapperClass">
        <Transition mode="out-in">
          <div :key="route.path">
            <component :is="Component" />
          </div>
        </Transition>
      </div>
    </router-view>

    <div class="absolute bottom-10 left-4">
      <PlayerMatchmakingStatus />
    </div>

    <Transition>
      <FriendsButton v-if="isFriendsButtonVisible" class="friends-button" />
    </Transition>

    <OnboardingOverlay v-if="isOnboardingOverlayEnabled" />
  </div>
</template>

<style scoped lang="postcss">
.client-layout {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  min-height: 100dvh;
}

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
  bottom: var(--size-6);
  left: var(--size-8);
}

.page-blur {
  backdrop-filter: blur(25px) brightness(0.8);
  transition:
    backdrop-filter 0.75s var(--ease-3),
    opacity 0.75s var(--ease-3);
}

/* light enough to recognize the place the player paused in */
.home-overworld .page-blur {
  backdrop-filter: blur(6px) brightness(0.6);
}
</style>
