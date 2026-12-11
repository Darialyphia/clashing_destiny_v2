<script setup lang="ts">
import UiIconButton from '@/ui/components/UiIconButton.vue';

const { cursor, snapshotCount, isPlaying, isAtStart, isAtEnd } = defineProps<{
  cursor: number;
  snapshotCount: number;
  isPlaying: boolean;
  isAtStart: boolean;
  isAtEnd: boolean;
}>();

const emit = defineEmits<{
  play: [];
  pause: [];
  rewind: [];
  stepForward: [];
}>();
</script>

<template>
  <div class="replay-controls surface" role="toolbar" aria-label="Replay controls">
    <span class="replay-label">Replay</span>
    <UiIconButton
      icon="mdi:skip-backward"
      aria-label="Rewind to the beginning"
      :disabled="isAtStart"
      @click="emit('rewind')"
    />
    <UiIconButton
      v-if="isPlaying"
      icon="mdi:pause"
      aria-label="Pause"
      @click="emit('pause')"
    />
    <UiIconButton
      v-else
      icon="mdi:play"
      aria-label="Play"
      :disabled="isAtEnd"
      @click="emit('play')"
    />
    <UiIconButton
      icon="mdi:step-forward"
      aria-label="Next step"
      :disabled="isPlaying || isAtEnd"
      @click="emit('stepForward')"
    />
    <span class="replay-progress">{{ cursor + 1 }} / {{ snapshotCount }}</span>
  </div>
</template>

<style scoped lang="postcss">
.replay-controls {
  position: fixed;
  top: var(--size-3);
  left: 50%;
  transform: translateX(-50%);
  /* above the game over screen, so the replay can be watched again from there */
  z-index: 21;

  display: flex;
  gap: var(--size-2);
  align-items: center;

  padding: var(--size-2) var(--size-3);

  color: white;
}

.replay-label {
  font-weight: var(--font-weight-7);
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.replay-progress {
  min-width: 7ch;
  font-variant-numeric: tabular-nums;
  text-align: end;
}
</style>
