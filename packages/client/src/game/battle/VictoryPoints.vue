<script setup lang="ts">
import type { BattleSide } from './battle';

/** The points a player has, out of what it takes to win: they pile up from the middle of the board toward their side. */
const { points, total } = defineProps<{
  points: number;
  total: number;
  side: BattleSide;
}>();

// two rows, so that the stars can be twice as large in the same width
const rows = computed(() => {
  const first = Math.ceil(total / 2);
  return [
    Array.from({ length: first }, (_, index) => index + 1),
    Array.from({ length: total - first }, (_, index) => first + index + 1)
  ];
});

/** the star that was just won */
const latest = ref(0);
watch(
  () => points,
  (now, before) => (latest.value = now > before ? now : 0)
);
</script>

<template>
  <div
    class="points"
    :class="side"
    role="img"
    :data-points="side"
    :aria-label="`${side === 'mine' ? 'You have' : 'Your opponent has'} ${points} victory points out of ${total}`"
  >
    <div v-for="(row, index) in rows" :key="index" class="row">
      <i
        v-for="n in row"
        :key="n"
        :data-point="n"
        :class="{ won: n <= points, 'is-new': n === latest }"
      />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.points {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(var(--u) * var(--star) * 0.02);
  &.theirs {
    flex-direction: column-reverse;
  }
}
.row {
  display: flex;
  gap: calc(var(--u) * var(--star) * 0.08);
}
i {
  width: calc(var(--u) * var(--star));
  aspect-ratio: 27 / 26;
  background: url('@/assets/ui/score-empty.png') center / 100% 100%;
  image-rendering: pixelated;
  filter: drop-shadow(0 calc(var(--u) * var(--star) * 0.05) 0 #0d0a11cc);
  &.won {
    background-image: url('@/assets/ui/score.png');
    filter: drop-shadow(0 calc(var(--u) * var(--star) * 0.05) 0 #0d0a11cc)
      drop-shadow(0 0 calc(var(--u) * var(--star) * 0.16) #ffb52e);
  }
  &.is-new {
    animation: won 0.7s var(--ease-out-3);
  }
}
@keyframes won {
  25% {
    transform: scale(1.9);
    filter: brightness(1.8)
      drop-shadow(0 0 calc(var(--u) * var(--star) * 0.4) #ffe9a8);
  }
}
@media (prefers-reduced-motion: reduce) {
  i.is-new {
    animation: none;
  }
}
</style>
