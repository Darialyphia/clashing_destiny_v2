<script setup lang="ts">
import SandboxTools from './SandboxTools.vue';
import { provideSandbox } from '../composables/useSandbox';
import GameScene from './GameScene.vue';
import GameSceneV2 from './GameSceneV2.vue';
import GameSettingsButton from './GameSettingsButton.vue';
import { useAutoPass } from '../composables/useAutoPass';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import DoubleBattlefield from './MinionZone/DoubleBattlefield.vue';

const homeRoute = useHomeRoute();

const { players, isNewScreen = false } = defineProps<{
  players: Parameters<typeof provideSandbox>[0]['players'];
  /** the redesigned one, see GameSceneV2 */
  isNewScreen?: boolean;
}>();

const sandbox = provideSandbox({
  rngSeed: `sandbox-${Math.random().toString(36).substring(2, 15)}`,
  players
});
useAutoPass(sandbox);
</script>

<template>
  <component
    :is="isNewScreen ? GameSceneV2 : GameScene"
    v-if="sandbox.client.value.isReady"
    :options="{
      teachingMode: true
    }"
  >
    <template #menu>
      <GameSettingsButton />
      <FancyButton :to="homeRoute" text="Quit" class="w-full" variant="error" />
    </template>

    <template #battlefield>
      <DoubleBattlefield />
    </template>
  </component>
  <SandboxTools :players="players" :is-new-screen="isNewScreen" />
</template>

<style scoped lang="postcss"></style>
