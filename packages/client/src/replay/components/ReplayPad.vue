<script setup lang="ts">
import { Icon } from '@iconify/vue';

/** The controls of a replay on the redesigned game screen, in the place of the button that players press to pass. */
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
  switchSide: [];
}>();

/** the edge of the button fills up as the game goes on */
const progress = computed(
  () => `${(cursor / Math.max(1, snapshotCount - 1)) * 360}deg`
);
const buttons = computed(() => [
  {
    icon: 'mdi:skip-backward',
    label: 'Back to the start',
    isDisabled: isAtStart,
    onClick: () => emit('rewind')
  },
  {
    icon: 'mdi:step-forward',
    label: 'Next step',
    isDisabled: isPlaying || isAtEnd,
    onClick: () => emit('stepForward')
  },
  {
    icon: 'mdi:swap-vertical',
    label: 'Watch from the other side',
    isDisabled: false,
    onClick: () => emit('switchSide')
  }
]);
</script>

<template>
  <div class="replay-pad" role="toolbar" aria-label="Replay">
    <button
      class="play"
      :style="{ '--time-left': progress }"
      :aria-label="isPlaying ? 'Pause' : 'Play'"
      :disabled="isAtEnd"
      @click="isPlaying ? emit('pause') : emit('play')"
    >
      <i class="rim px-cut" />
      <span class="face px-cut play-face">
        <Icon :icon="isPlaying ? 'mdi:pause' : 'mdi:play'" />
      </span>
    </button>
    <button
      v-for="button in buttons"
      :key="button.label"
      class="small px-cut plaque"
      :aria-label="button.label"
      :title="button.label"
      :disabled="button.isDisabled"
      @click="button.onClick"
    >
      <Icon :icon="button.icon" />
    </button>
  </div>
</template>

<style scoped lang="postcss">
.replay-pad {
  --size: 1;
  --p: calc(var(--u) * var(--size));
  display: grid;
  grid-template-columns: repeat(3, calc(var(--p) * 64));
  gap: calc(var(--p) * 9);
  .is-phone & {
    --size: 0.62;
  }
}
button {
  display: grid;
  place-items: center;
  transition: scale 0.3s var(--spring);
  &:not(:disabled):hover {
    scale: 1.05;
  }
  &:not(:disabled):active {
    scale: 0.94;
  }
  &:disabled {
    filter: grayscale(0.7) brightness(0.6);
  }
}
.play {
  --step: calc(var(--p) * 5);
  position: relative;
  grid-column: 1 / -1;
  height: calc(var(--p) * 72);
  font-size: calc(var(--p) * 46);
  color: white;
}
.rim {
  position: absolute;
  inset: 0;
  background: conic-gradient(
    #ffd76e var(--time-left),
    #3b2f45 calc(var(--time-left) + 1deg)
  );
  transition: --time-left 0.4s ease-out;
}
.face {
  position: absolute;
  inset: calc(var(--p) * 8);
  display: grid;
  place-items: center;
}
.small {
  height: calc(var(--p) * 58);
  font-size: calc(var(--p) * 32);
  color: var(--gold);
}
</style>
