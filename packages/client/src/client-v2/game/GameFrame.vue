<script setup lang="ts">
import type { Fighters } from './fighters';
import { useMusic } from '@/music/useMusic';
import ScreenStage from '../components/ScreenStage.vue';
import MatchFound from './MatchFound.vue';

/**
 * A game and what is around it: its players meet over the board while it loads,
 * and the end of the game takes the place of the board. See useGameRun for its state.
 */
const { fighters, isReady, isOver, statusText } = defineProps<{
  /** null while they are not known */
  fighters: Fighters | null;
  /** the board can be seen */
  isReady: boolean;
  /** the end is shown rather than the board */
  isOver: boolean;
  statusText?: string;
}>();
/** the players are done meeting */
const isIntroVisible = defineModel<boolean>('isIntroVisible', {
  required: true
});
defineSlots<{ board?: () => any; end?: () => any }>();

useMusic(() => {
  // the end has its own sounds
  if (isOver) return { track: null };
  // it starts with the players running at each other
  return fighters ? { track: 'battle' } : null;
});
</script>

<template>
  <div class="game-frame">
    <ScreenStage v-if="isOver">
      <slot name="end" />
    </ScreenStage>
    <template v-else>
      <slot name="board" />
      <ScreenStage v-if="isIntroVisible" is-over-board>
        <MatchFound
          v-if="fighters"
          :fighters="fighters"
          :is-ready="isReady"
          :status-text="statusText"
          @opened="isIntroVisible = false"
        />
        <div v-else class="cover" />
      </ScreenStage>
    </template>
  </div>
</template>

<style scoped lang="postcss">
.game-frame {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  height: 100dvh;
}
.cover {
  position: absolute;
  inset: 0;
  background: var(--ink);
}
</style>
