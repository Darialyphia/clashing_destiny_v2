<script setup lang="ts">
/** A large button with a gold edge: it grows with its text. */
const { label, isQuiet = false } = defineProps<{
  label: string;
  /** not what the player is expected to press */
  isQuiet?: boolean;
}>();
</script>

<template>
  <button class="metal px-cut" :class="{ 'is-quiet': isQuiet }">
    <span class="px-cut play-face">{{ label }}</span>
  </button>
</template>

<style scoped lang="postcss">
.metal {
  display: grid;
  min-width: calc(var(--u) * var(--w, 230));
  min-height: calc(var(--u) * var(--h, 78));
  padding: calc(var(--step) * 1);
  background: linear-gradient(#fff1c9, var(--gold) 30%, var(--bronze));
  transition: scale 0.3s var(--spring);
  &:not(:disabled):hover {
    scale: 1.04;
  }
  &:not(:disabled):active {
    scale: 0.95;
  }
  &:disabled {
    filter: grayscale(0.85) brightness(0.65);
  }
}
span {
  display: grid;
  place-items: center;
  padding: 0.2em var(--inset, 0.8em);
  text-align: center;
  text-wrap: balance;
  font: 800 calc(var(--u) * var(--text, 34)) / 1.05 var(--display);
  color: white;
}
.is-quiet > span {
  background: linear-gradient(#544c5c, #3a3441 52%, #2d2833 54%, #3a3441);
  color: #f0e6d8;
}
</style>
