<script setup lang="ts">
import '../client-v2.css';
import { useMusic } from '@/music/useMusic';
import { useBodyClass } from '@/shared/composables/useBodyClass';
import { rememberHome } from '@/shared/composables/useHomeRoute';
import { useOnboardingProgress } from '@/tutorial/onboarding/useOnboarding';
import { provideDrawers } from '../composables/useDrawers';
import { providePlay } from '../composables/usePlay';
import { mountStage, provideStage } from '../composables/useStage';
import ChallengeNotice from './ChallengeNotice.vue';
import ClientScene from './ClientScene.vue';
import ClientTopBar from './ClientTopBar.vue';
import Introduction from './Introduction.vue';
import FriendsDrawer from './FriendsDrawer.vue';
import InstallDrawer from './InstallDrawer.vue';
import PixelFx from './PixelFx.vue';
import PlayDock from './PlayDock.vue';
import SettingsDrawer from './SettingsDrawer.vue';

/** The scene, the top bar and Play stay in place: only the page between them changes. */
const stage = provideStage();
const { isCompact } = stage;
useBodyClass('has-client-v2');
useBodyClass('is-client-v2-compact', isCompact);
provideDrawers(stage);
const { look, lobby } = providePlay();
rememberHome('ClientV2Home');
useMusic({ track: 'menu' });

// the packs are opened in a place of their own, with nothing around it
const route = useRoute();
const isAway = computed(() => route.name === 'ClientV2Packs');

// new players start with the missions. What is about the missions stays open, and nobody is taken out of a lobby
const { progress } = useOnboardingProgress();
const isNewPlayer = computed(
  () => !!progress.value && !progress.value.isComplete
);
const introduction = computed(() => {
  if (!isNewPlayer.value) return null;
  const isOpen =
    route.name === 'ClientV2Learn' ||
    route.name === 'ClientV2Rules' ||
    (route.name === 'ClientV2Lobbies' && !!lobby.value);
  return isOpen ? null : progress.value;
});

mountStage(stage, useTemplateRef('root'), useTemplateRef('fxCanvas'));
</script>

<template>
  <div>
    <div
      class="client-v2"
      :class="{ 'is-compact': isCompact }"
      :style="{ '--play': look.colors[0], '--play-deep': look.colors[1] }"
    >
      <div ref="root" class="stage">
        <ClientScene v-show="!isAway" :is-introducing="!!introduction" />

        <router-view v-slot="{ Component, route: page }">
          <Transition name="section" mode="out-in">
            <!-- the transition is stuck for good when a page swaps its own root while it is there, like once its
                 data is loaded: it animates this element instead -->
            <div :key="introduction ? 'introduction' : page.path">
              <Introduction
                v-if="introduction"
                class="section"
                :progress="introduction"
              />
              <component :is="Component" v-else class="section" />
            </div>
          </Transition>
        </router-view>

        <template v-if="!isAway && !introduction">
          <ClientTopBar />
          <PlayDock v-if="!isNewPlayer || lobby" />
          <FriendsDrawer />
          <SettingsDrawer />
          <InstallDrawer />
        </template>
        <ChallengeNotice />
      </div>
      <PixelFx ref="fxCanvas" />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.stage {
  position: absolute;
  inset: 0;
  isolation: isolate;
}
</style>
