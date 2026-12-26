<script setup lang="ts">
import { onKeyStroke, useEventListener } from '@vueuse/core';
import './prototype.css';
import { providePrototype } from './usePrototype';
import Scene from './Scene.vue';
import PixelFx from './PixelFx.vue';
import TopBar from './TopBar.vue';
import PlayDock from './PlayDock.vue';
import ModePicker from './ModePicker.vue';
import FriendsDrawer from './FriendsDrawer.vue';
import SettingsDrawer from './SettingsDrawer.vue';
import ChallengeNotice from './ChallengeNotice.vue';
import MatchFound from './MatchFound.vue';
import GameOver from './gameover/GameOver.vue';
import HomeSection from './HomeSection.vue';
import CollectionSection from './CollectionSection.vue';
import ShopSection from './ShopSection.vue';
import LearnSection from './LearnSection.vue';
import GiftsSection from './GiftsSection.vue';
import LobbySection from './LobbySection.vue';
import ProfileSection from './ProfileSection.vue';
import SetupSection from './SetupSection.vue';

// three.js comes with it: only loaded once it is needed
const PacksSection = defineAsyncComponent(() => import('./PacksSection.vue'));

const proto = providePrototype();
const {
  section,
  isCompact,
  isChoosingMode,
  playColors,
  drawer,
  profileName,
  social,
  matchStatus,
  battle,
  toasts,
  stage,
  fx,
  hover,
  press,
  toggleModes
} = proto;

const sections = {
  home: HomeSection,
  collection: CollectionSection,
  shop: ShopSection,
  learn: LearnSection,
  gifts: GiftsSection,
  lobbies: LobbySection,
  setup: SetupSection,
  packs: PacksSection,
  profile: ProfileSection
};

// the packs are opened in a place of their own, with nothing around it
const isAway = computed(() => section.value === 'packs');

const sceneRef = useTemplateRef('scene');
const fxRef = useTemplateRef('fxCanvas');
const stageRef = useTemplateRef('stageEl');
onMounted(() => {
  stage.value = stageRef.value;
  fx.value = {
    burst: options => fxRef.value?.burst(options),
    flow: options => fxRef.value?.flow(options),
    gust: power => sceneRef.value?.gust(power)
  };
});

// every control gets its hover and press sounds from here
const CONTROLS = 'button:not(:disabled), a';
let hovered: Element | null = null;
useEventListener(stageRef, 'pointerover', (e: PointerEvent) => {
  const control = (e.target as Element).closest(CONTROLS);
  if (control && control !== hovered && e.pointerType === 'mouse') hover();
  hovered = control;
});
useEventListener(stageRef, 'pointerdown', (e: PointerEvent) => {
  if ((e.target as Element).closest(CONTROLS)) press();
});

onKeyStroke('Escape', () => {
  if (drawer.value === 'friends' && social.chatName.value) {
    social.chatName.value = null;
  } else if (drawer.value) drawer.value = null;
  else toggleModes(false);
});
</script>

<template>
  <div
    class="proto"
    :class="{ 'is-compact': isCompact }"
    :style="{ '--play': playColors[0], '--play-deep': playColors[1] }"
  >
    <div ref="stageEl" class="stage">
      <Scene v-show="!isAway" ref="scene" />

      <Transition name="section" mode="out-in">
        <component
          :is="sections[section]"
          v-if="!isChoosingMode"
          :key="section === 'profile' ? `profile-${profileName}` : section"
          class="section"
        />
        <ModePicker v-else class="section" />
      </Transition>

      <TopBar v-if="!isAway" />
      <PlayDock v-if="!isAway" />
      <FriendsDrawer />
      <SettingsDrawer />
      <ChallengeNotice v-if="!isAway" />
      <MatchFound v-if="matchStatus === 'found'" />
      <GameOver
        v-else-if="matchStatus === 'over'"
        :key="battle.finished.value?.id"
      />

      <TransitionGroup tag="ul" name="toast" class="toasts" role="status">
        <li v-for="item in toasts" :key="item.id">
          <i class="px-frame px-cut" />
          {{ item.text }}
        </li>
      </TransitionGroup>
    </div>
    <PixelFx ref="fxCanvas" />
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

.toasts {
  position: absolute;
  z-index: 62;
  top: 7rem;
  left: 50%;
  translate: -50%;
  display: grid;
  justify-items: center;
  gap: 0.6rem;
  padding: 0;
  list-style: none;
  pointer-events: none;
  > li {
    position: relative;
    isolation: isolate;
    padding: 0.8rem 1.6rem;
    font-size: 1.15rem;
    font-weight: 700;
    transition:
      opacity 0.3s,
      translate 0.5s var(--spring);
  }
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  translate: 0 -2rem;
}
</style>
