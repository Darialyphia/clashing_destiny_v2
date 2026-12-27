<script setup lang="ts">
import type { BattleSide, CardFace } from './battle';
import { useDetailsOf } from './useCardDetails';

/** A card that is only named: it can still be read. */
const { face } = defineProps<{
  face: CardFace;
  side: BattleSide;
}>();
// a tap has nothing else to do here
const details = useDetailsOf(computed(() => ({ face, isUsable: true })));
</script>

<template>
  <button class="card-name" :class="side" v-on="details">
    {{ face.name }}
  </button>
</template>

<style scoped lang="postcss">
.card-name {
  display: inline;
  padding: 0;
  font: inherit;
  font-weight: 700;
  color: #8fd0ff;
  text-decoration: underline;
  text-decoration-color: rgb(from currentColor r g b / 0.4);
  text-underline-offset: 0.15em;
  user-select: none;
  -webkit-touch-callout: none;
  &.theirs {
    color: #ff9d94;
  }
  &:hover {
    text-decoration-color: currentColor;
  }
}
</style>
