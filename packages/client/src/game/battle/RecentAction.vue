<script setup lang="ts">
import { Icon } from '@iconify/vue';
import CardThumb from './CardThumb.vue';
import type { LogEntry } from './useBattleLog';
import { useDetailsOf } from './useCardDetails';

/** The card that did something, with what it did. It can be read again. */
const { entry } = defineProps<{ entry: LogEntry; size: number }>();
const details = useDetailsOf(
  computed(() =>
    entry.subject ? { face: entry.subject, isUsable: true } : null
  )
);
const label = computed(() =>
  entry.tokens
    .map(token => {
      if (typeof token === 'string') return token;
      return 'card' in token ? token.card.name : token.text;
    })
    .join(' ')
);
</script>

<template>
  <button
    class="recent-action"
    :class="entry.side"
    :aria-label="label"
    v-on="details"
  >
    <CardThumb :face="entry.subject ?? null" :size="size" />
    <Icon class="icon" :icon="entry.icon" />
  </button>
</template>

<style scoped lang="postcss">
.recent-action {
  --side: var(--mine);
  --edge: calc(var(--u) * 3);
  position: relative;
  display: block;
  padding: 0;
  box-shadow:
    0 0 0 var(--edge) var(--side),
    0 0 0 calc(var(--edge) * 1.6) #0d0a11,
    0 calc(var(--u) * 4) calc(var(--u) * 8) #0d0a11;
  user-select: none;
  -webkit-touch-callout: none;
  &.theirs {
    --side: var(--theirs);
  }
  &:hover {
    filter: brightness(1.2);
  }
  .is-phone & {
    --edge: calc(var(--u) * 1.4);
    /* a finger needs more than what is shown */
    &::after {
      content: '';
      position: absolute;
      inset: calc(var(--u) * -8) calc(var(--u) * -2);
    }
  }
}
.icon {
  position: absolute;
  right: calc(var(--edge) * -1.4);
  bottom: calc(var(--edge) * -1.4);
  padding: calc(var(--u) * 3);
  width: calc(var(--u) * 24);
  height: calc(var(--u) * 24);
  color: white;
  background: var(--side);
  box-shadow: 0 0 0 calc(var(--edge) * 0.7) #0d0a11;
  .is-phone & {
    padding: calc(var(--u) * 1.4);
    width: calc(var(--u) * 12);
    height: calc(var(--u) * 12);
  }
}
</style>
