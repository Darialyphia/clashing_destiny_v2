<script setup lang="ts">
import UiIconButton from '@/ui/components/UiIconButton.vue';

const { isPlaying, isAtStart, isAtEnd, watchedPlayerName } = defineProps<{
  cursor: number;
  snapshotCount: number;
  isPlaying: boolean;
  isAtStart: boolean;
  isAtEnd: boolean;
  // the player whose side the replay is watched from
  watchedPlayerName: string;
}>();

const emit = defineEmits<{
  play: [];
  pause: [];
  rewind: [];
  stepForward: [];
  switchSide: [];
}>();
</script>

<template>
  <!-- in the body, like the modals, so it can sit on top of them -->
  <Teleport to="body">
    <div
      class="replay-controls surface"
      role="toolbar"
      aria-label="Replay controls"
    >
      <UiIconButton
        class="control"
        icon="mdi:skip-backward"
        aria-label="Rewind to the beginning"
        :disabled="isAtStart"
        @click="emit('rewind')"
      />
      <UiIconButton
        v-if="isPlaying"
        class="control"
        icon="mdi:pause"
        aria-label="Pause"
        @click="emit('pause')"
      />
      <UiIconButton
        v-else
        class="control"
        icon="mdi:play"
        aria-label="Play"
        :disabled="isAtEnd"
        @click="emit('play')"
      />
      <UiIconButton
        icon="mdi:step-forward"
        class="control"
        aria-label="Next step"
        :disabled="isPlaying || isAtEnd"
        @click="emit('stepForward')"
      />

      <div class="replay-side">
        <UiIconButton
          icon="mdi:swap-vertical"
          aria-label="Watch from the other player's side"
          @click="emit('switchSide')"
        />
        <span>{{ watchedPlayerName }}</span>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="postcss">
.replay-controls {
  position: fixed;
  bottom: var(--size-7);
  right: var(--size-12);
  /* above the game over screen and the modals, like the mulligan, which can't be closed */
  z-index: 50;
  /* an open modal disables pointer events on everything else */
  pointer-events: auto;

  display: flex;
  gap: var(--size-2);
  align-items: center;

  padding: var(--size-2) var(--size-3);

  color: white;
}

.replay-side {
  display: flex;
  gap: var(--size-2);
  align-items: center;
  padding-inline-start: var(--size-2);
  border-inline-start: solid var(--border-size-1) var(--border-dimmed);
}

.control:disabled {
  background-color: var(--ui-button-bg, var(--gray-10));
  opacity: 0.5;
}
</style>
