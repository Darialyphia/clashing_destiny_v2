<script setup lang="ts">
import { useElementBounding } from '@vueuse/core';
import {
  useIsCurrentTextBoxHidden,
  useTutorial
} from '../../pages/client/tutorial/useTutorial';

const { client } = useTutorial();
// the highlight belongs to its text box, so it hides with it
const isHidden = useIsCurrentTextBoxHidden();

const rect = useElementBounding(
  computed(() => client.value.ui.highlightedElement)
);
const RECT_PADDING = 15;
</script>

<template>
  <div
    class="highlight"
    v-if="client.ui.highlightedElement && !isHidden"
    :style="{
      '--left': `${rect.left.value - RECT_PADDING}`,
      '--top': `${rect.top.value - RECT_PADDING}`,
      '--width': `${rect.width.value + RECT_PADDING * 2}`,
      '--height': `${rect.height.value + RECT_PADDING * 2}`
    }"
  />
</template>

<style scoped lang="postcss">
@keyframes highlight-pulse {
  50% {
    backdrop-filter: brightness(1.5);
  }
}

.highlight {
  position: fixed;
  inset: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
  box-shadow: 0 0 0 100vmax hsl(0 0 0 / 0.5);
  translate: calc(1px * var(--left)) calc(1px * var(--top));
  scale: calc(var(--width)) calc(var(--height));
  transform-origin: top left;
  transform:
    translate 0.5s var(--ease-3),
    scale 0.5s var(--ease-3);
  animation: highlight-pulse 2s infinite;
  transition: box-shadow 0.3s var(--ease-3);
  @starting-style {
    box-shadow: 0 0 0 100vmax hsl(0 0 0 / 0);
  }
}
</style>
