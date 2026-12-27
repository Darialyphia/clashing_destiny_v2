<script setup lang="ts">
import { useTweenedNumber } from '@/shared/composables/useTweenedNumber';
import type { RatingChange } from './outcome';

/** The new rating, rolling up or down from the one before the game. */
const { mmr } = defineProps<{ mmr: RatingChange }>();

const ROLL_MS = 900;
const shown = ref(mmr.before);
const { value } = useTweenedNumber(() => shown.value, ROLL_MS);
let timeout: ReturnType<typeof setTimeout>;
onMounted(() => {
  timeout = setTimeout(() => {
    shown.value = mmr.after;
  }, 350);
});
onBeforeUnmount(() => clearTimeout(timeout));

const change = computed(() => mmr.after - mmr.before);
const signed = computed(() => {
  if (!change.value) return '±0';
  return change.value > 0 ? `+${change.value}` : `−${-change.value}`;
});
</script>

<template>
  <section class="rating">
    <h2>MMR</h2>
    <p>
      <strong>{{ value.toLocaleString('en') }}</strong>
      <span :class="{ 'is-gain': change > 0, 'is-loss': change < 0 }">
        {{ signed }}
      </span>
    </p>
  </section>
</template>

<style scoped lang="postcss">
h2 {
  font-size: 1.6rem;
  color: var(--soft);
}
p {
  display: flex;
  align-items: center;
  gap: 1.4rem;
  margin: 0;
}
strong {
  font: 900 4.4rem/1 var(--display);
  font-variant-numeric: tabular-nums;
}
span {
  font-size: 2rem;
  font-weight: 900;
  color: var(--soft);
  animation: pop 0.5s 0.35s var(--spring) backwards;
  &.is-gain {
    color: #7debb0;
  }
  &.is-loss {
    color: #ff9aa3;
  }
}
@keyframes pop {
  from {
    opacity: 0;
    scale: 2.4;
  }
}
</style>
