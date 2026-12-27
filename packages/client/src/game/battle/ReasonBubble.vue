<script setup lang="ts">
import type { Refusal } from './useDrag';

/** Why something can't be done, above what was tried. The parent places it, by its bottom. */
const { refusal } = defineProps<{ refusal: Refusal | null }>();
</script>

<template>
  <div class="reason">
    <Transition name="reason">
      <p v-if="refusal" :key="refusal.key" class="px-cut plaque" role="status">
        <b>{{ refusal.reason }}</b>
      </p>
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
.reason {
  position: absolute;
  left: 50%;
  translate: -50% 0;
  display: grid;
  pointer-events: none;
}
p {
  grid-area: 1 / 1;
  margin: 0;
  padding: 0.45em 1.1em;
  white-space: nowrap;
  font: 600 1.25em / 1.2 var(--display);
  color: #ffd9c2;
}
b {
  font-weight: inherit;
}
.reason-enter-active,
.reason-leave-active {
  transition:
    opacity 0.15s ease,
    translate 0.2s var(--ease-out-3);
}
.reason-enter-from {
  opacity: 0;
  translate: 0 40%;
}
.reason-leave-to {
  opacity: 0;
}
</style>
