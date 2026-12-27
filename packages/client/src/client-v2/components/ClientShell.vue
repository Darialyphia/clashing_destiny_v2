<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import '../client-v2.css';
import OnboardingOverlay from '@/tutorial/onboarding/OnboardingOverlay.vue';
import { rememberHome } from '@/shared/composables/useHomeRoute';
import { provideDrawers } from '../composables/useDrawers';
import { providePlay } from '../composables/usePlay';
import { provideStage } from '../composables/useStage';
import ChallengeNotice from './ChallengeNotice.vue';
import ClientScene from './ClientScene.vue';
import ClientTopBar from './ClientTopBar.vue';
import FriendsDrawer from './FriendsDrawer.vue';
import PixelFx from './PixelFx.vue';
import PlayDock from './PlayDock.vue';
import SettingsDrawer from './SettingsDrawer.vue';

/** The scene, the top bar and Play stay in place: only the page between them changes. */
const { element, fx, isCompact, hover, press, playSound } = provideStage();
provideDrawers({ playSound });
const { look } = providePlay();
rememberHome('ClientV2Home');

// the packs are opened in a place of their own, with nothing around it
const route = useRoute();
const isAway = computed(() => route.name === 'ClientV2Packs');

const stage = useTemplateRef('stage');
const fxCanvas = useTemplateRef('fxCanvas');
onMounted(() => {
  element.value = stage.value;
  fx.value = {
    burst: options => fxCanvas.value?.burst(options),
    flow: options => fxCanvas.value?.flow(options)
  };
});

// every control gets its hover and press sounds from here
const CONTROLS = 'button:not(:disabled), a';
let hovered: Element | null = null;
useEventListener(stage, 'pointerover', (e: PointerEvent) => {
  const control = (e.target as Element).closest(CONTROLS);
  if (control && control !== hovered && e.pointerType === 'mouse') hover();
  hovered = control;
});
useEventListener(stage, 'pointerdown', (e: PointerEvent) => {
  if ((e.target as Element).closest(CONTROLS)) press();
});
</script>

<template>
  <div>
    <div
      class="client-v2"
      :class="{ 'is-compact': isCompact }"
      :style="{ '--play': look.colors[0], '--play-deep': look.colors[1] }"
    >
      <div ref="stage" class="stage">
        <ClientScene v-show="!isAway" />

        <router-view v-slot="{ Component, route: page }">
          <Transition name="section" mode="out-in">
            <component :is="Component" :key="page.path" class="section" />
          </Transition>
        </router-view>

        <template v-if="!isAway">
          <ClientTopBar />
          <PlayDock />
          <FriendsDrawer />
          <SettingsDrawer />
        </template>
        <ChallengeNotice />
      </div>
      <PixelFx ref="fxCanvas" />
    </div>

    <!-- keeps the look of the current UI for now -->
    <OnboardingOverlay />
  </div>
</template>

<style scoped lang="postcss">
.stage {
  position: absolute;
  inset: 0;
  isolation: isolate;
}

.section {
  position: absolute;
  inset: 0;
  z-index: 10;
}
</style>
