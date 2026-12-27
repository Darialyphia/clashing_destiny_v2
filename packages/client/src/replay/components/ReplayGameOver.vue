<script setup lang="ts">
import {
  useMyPlayer,
  useOpponentPlayer
} from '@/game/composables/useGameClient';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';

// relative to the side the replay is watched from
const {
  hasWon,
  isDraw,
  isNewScreen = false
} = defineProps<{
  hasWon: boolean;
  isDraw: boolean;
  /** on the redesigned game screen, see GameSceneV2 */
  isNewScreen?: boolean;
}>();

const emit = defineEmits<{ watchAgain: [] }>();

const homeRoute = useHomeRoute();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();

const winnerName = computed(() =>
  hasWon ? myPlayer.value.name : opponent.value.name
);
</script>

<template>
  <section v-if="isNewScreen" class="client-v2 end">
    <h1>{{ isDraw ? 'It’s a draw' : `${winnerName} wins` }}</h1>
    <button class="btn is-main px-cut" @click="emit('watchAgain')">
      Watch again
    </button>
    <RouterLink class="btn px-cut" :to="homeRoute">Back to home</RouterLink>
  </section>
  <p v-else-if="isDraw">The game is a draw.</p>
  <p v-else>{{ winnerName }} won the game.</p>
  <div v-if="!isNewScreen" class="actions">
    <FancyButton
      text="Watch again"
      class="w-full"
      @click="emit('watchAgain')"
    />
    <slot />
  </div>
</template>

<style scoped lang="postcss">
.end {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 1rem;
  font-size: 1.4rem;
  background: none;
}
h1 {
  font-size: clamp(2.6rem, 11vh, 5rem);
}
.actions {
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  margin-top: var(--size-4);
}
</style>
