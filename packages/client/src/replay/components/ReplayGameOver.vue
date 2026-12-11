<script setup lang="ts">
import { useMyPlayer, useOpponentPlayer } from '@/game/composables/useGameClient';
import FancyButton from '@/ui/components/FancyButton.vue';

// relative to the side the replay is watched from
const { hasWon } = defineProps<{ hasWon: boolean }>();

const emit = defineEmits<{ watchAgain: [] }>();

const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();

const winnerName = computed(() =>
  hasWon ? myPlayer.value.name : opponent.value.name
);
</script>

<template>
  <p>{{ winnerName }} won the game.</p>
  <FancyButton text="Watch again" @click="emit('watchAgain')" />
</template>
