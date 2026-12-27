<script setup lang="ts">
import '../client-v2.css';
import PixelFx from '../components/PixelFx.vue';
import { mountStage, provideStage } from '../composables/useStage';

/** What a screen around a game is shown on, as the game is outside of the shell. */
const { isOverBoard = false } = defineProps<{
  /** the board stays visible behind it, and keeps its own size: only `--rem` scales then */
  isOverBoard?: boolean;
}>();

// a stage is one or the other for as long as it is there
const stage = provideStage({ isRootScaled: !isOverBoard });
const { isCompact, rem } = stage;
mountStage(stage, useTemplateRef('stage'), useTemplateRef('fxCanvas'));
</script>

<template>
  <div
    class="client-v2 game-stage"
    :class="{ 'is-compact': isCompact, 'is-over-board': isOverBoard }"
    :style="{ '--rem': rem }"
  >
    <div ref="stage" class="stage">
      <slot />
    </div>
    <PixelFx ref="fxCanvas" />
  </div>
</template>

<style scoped lang="postcss">
.game-stage.is-over-board {
  /* above everything the board shows, its modals included */
  z-index: 1100;
  background: none;
}
.stage {
  position: absolute;
  inset: 0;
  isolation: isolate;
}
</style>
