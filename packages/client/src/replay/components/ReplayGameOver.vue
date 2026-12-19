<script setup lang="ts">
import {
  useMyPlayer,
  useOpponentPlayer
} from '@/game/composables/useGameClient';
import FancyButton from '@/ui/components/FancyButton.vue';

// relative to the side the replay is watched from
const { hasWon, isDraw } = defineProps<{
  hasWon: boolean;
  isDraw: boolean;
}>();

const emit = defineEmits<{ watchAgain: [] }>();

const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();

const winnerName = computed(() =>
  hasWon ? myPlayer.value.name : opponent.value.name
);
</script>

<template>
  <p v-if="isDraw">The game is a draw.</p>
  <p v-else>{{ winnerName }} won the game.</p>
  <div class="actions">
    <FancyButton
      text="Watch again"
      class="w-full"
      @click="emit('watchAgain')"
    />
    <slot />
  </div>
</template>

<style scoped lang="postcss">
.actions {
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  margin-top: var(--size-4);
}
</style>
