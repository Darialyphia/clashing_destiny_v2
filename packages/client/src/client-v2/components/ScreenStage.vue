<script setup lang="ts">
import '../client-v2.css';
import { useBodyClass } from '@/shared/composables/useBodyClass';
import PixelFx from './PixelFx.vue';
import { mountStage, provideStage } from '../composables/useStage';

/** What a screen outside of the shell is shown on: signing in, and what is around a game. */
const { isOverBoard = false } = defineProps<{
  /** the board stays visible behind it, and keeps its own size: only `--rem` scales then */
  isOverBoard?: boolean;
}>();

// a stage is one or the other for as long as it is there
const stage = provideStage({ isRootScaled: !isOverBoard });
const { isCompact, rem } = stage;
useBodyClass('has-client-v2');
mountStage(stage, useTemplateRef('root'), useTemplateRef('fxCanvas'));
</script>

<template>
  <div
    class="client-v2 screen-stage"
    :class="{ 'is-compact': isCompact, 'is-over-board': isOverBoard }"
    :style="{ '--rem': rem }"
  >
    <div ref="root" class="stage">
      <slot />
    </div>
    <PixelFx ref="fxCanvas" />
  </div>
</template>

<style scoped lang="postcss">
.screen-stage.is-over-board {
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
