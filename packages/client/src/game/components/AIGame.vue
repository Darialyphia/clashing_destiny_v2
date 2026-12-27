<script setup lang="ts">
import { provideAIGame, type AIGameOptions } from '../composables/useAIGame';
import GameScene from './GameScene.vue';
import GameSceneV2 from './GameSceneV2.vue';
import GameSettingsButton from './GameSettingsButton.vue';
import { useAutoPass } from '../composables/useAutoPass';
import { useInitiativeNotification } from '../composables/useInitiativeNotification';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import DoubleBattlefield from './MinionZone/DoubleBattlefield.vue';

const homeRoute = useHomeRoute();

const { options, isNewScreen = false } = defineProps<{
  options: AIGameOptions;
  /** the redesigned one, see GameSceneV2 */
  isNewScreen?: boolean;
}>();
const emit = defineEmits<{ playAgain: [] }>();

const { client, playerId } = provideAIGame(options);
useAutoPass({ client, playerId });
useInitiativeNotification({ client, playerId });
</script>

<template>
  <component
    :is="isNewScreen ? GameSceneV2 : GameScene"
    v-if="client.isReady"
    :options="{ teachingMode: false }"
  >
    <template #menu>
      <GameSettingsButton />
      <FancyButton
        text="Surrender"
        variant="error"
        class="w-full"
        @click="client.surrender()"
      />
      <FancyButton :to="homeRoute" text="Quit" class="w-full" variant="error" />
    </template>

    <template #game-over="{ hasWon }">
      <p v-if="hasWon">You have won the game!</p>
      <p v-else>You have lost the game.</p>
      <div class="game-over-actions">
        <FancyButton text="Play Again" @click="emit('playAgain')" />
        <FancyButton text="Back to Home" :to="homeRoute" />
      </div>
    </template>

    <template #battlefield>
      <DoubleBattlefield />
    </template>
  </component>
</template>

<style scoped lang="postcss">
.game-over-actions {
  display: flex;
  gap: var(--size-4);
  margin-top: var(--size-5);
}
</style>
