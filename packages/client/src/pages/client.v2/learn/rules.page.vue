<script setup lang="ts">
import { useStage } from '@/client-v2/composables/useStage';
import GameRules from '@/tutorial/components/GameRules.vue';

definePage({
  name: 'ClientV2Rules'
});

const { scale } = useStage();
</script>

<template>
  <main class="rules">
    <header data-in="left">
      <h1>Rules</h1>
      <RouterLink :to="{ name: 'ClientV2Learn' }" class="link">
        Back to the missions
      </RouterLink>
    </header>
    <!-- GameRules looks for this class to know which chapter is being read -->
    <div
      class="how-to-play-container scroll"
      data-in
      :style="{ '--scale': scale }"
    >
      <GameRules />
    </div>
  </main>
</template>

<style scoped lang="postcss">
.rules {
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 1.5rem;
  padding: 7.5rem 0 0 3rem;
}
header {
  display: flex;
  align-items: baseline;
  gap: 1.75rem;
  h1 {
    font-size: 3rem;
  }
  .link {
    font-size: 1.2rem;
  }
}
/* leaves the corner of Play free */
.how-to-play-container {
  width: 84rem;
  min-height: 0;
}
/* the panels, titles and cards of GameRules, in the look of the other screens */
.how-to-play-container :deep(.surface) {
  border: 0;
  border-image: none;
  border-radius: 0;
  background: var(--surface);
  box-shadow: inset 0 0 0 0.12rem rgb(from var(--bronze) r g b / 0.6);
  backdrop-filter: none;
}
.how-to-play-container :deep(h2) {
  font-family: var(--display);
  font-size: 2rem;
  color: var(--gold);
}
.how-to-play-container :deep(.font-serif) {
  font-family: var(--display);
}
.how-to-play-container :deep(input) {
  border-radius: 0;
  font-family: inherit;
  background: var(--sunk);
}
.how-to-play-container :deep([style*='--pixel-scale']) {
  --pixel-scale: calc(1.5 * var(--scale)) !important;
}
.how-to-play-container :deep(section [class*='bg-slate-']),
.how-to-play-container :deep(section > .absolute) {
  background: var(--sunk);
}
/* the chapter that is being read */
.how-to-play-container :deep(aside button.font-bold) {
  color: var(--cyan);
  background: rgb(from var(--cyan) r g b / 0.1);
  border-color: transparent;
  border-radius: 0;
  box-shadow: none;
}

.is-compact .how-to-play-container {
  width: 71rem;
}
</style>
