<script setup lang="ts">
import InspectableCard from '@/card/components/InspectableCard.vue';
import { Icon } from '@iconify/vue';
import type { BattleLogEntry } from '../composables/useBattleLog';
import { useMyPlayer } from '../composables/useGameClient';
import { useBattleLogHighlight } from '../composables/useBattleLogHighlight';

const { entry, inspectable = true } = defineProps<{
  entry: BattleLogEntry;
  inspectable?: boolean;
}>();

const myPlayer = useMyPlayer();
const isOpponent = (playerId: string) => playerId !== myPlayer.value?.id;

const highlightedCardId = useBattleLogHighlight();
const highlight = (cardId: string | null) => {
  highlightedCardId.value = cardId;
};
onUnmounted(() => {
  if (entry.tokens.some(t => t.kind === 'card' && t.card.id === highlightedCardId.value)) {
    highlight(null);
  }
});
</script>

<template>
  <span class="battle-log-entry">
    <span class="gutter" aria-hidden="true">
      <Icon v-if="entry.icon" :icon="entry.icon" class="icon" />
    </span>
    <span class="tokens">
      <template v-for="(token, index) in entry.tokens" :key="index">
        <template v-if="index > 0">{{ ' ' }}</template>
        <template v-if="token.kind === 'text'">{{ token.text }}</template>

        <span v-else-if="token.kind === 'stat'" class="stat" :class="token.tone">
          {{ token.text }}
        </span>

        <span
          v-else-if="token.kind === 'player'"
          class="player-name"
          :class="{ 'is-opponent': isOpponent(token.player.id) }"
        >
          {{ token.player.name }}
        </span>

        <InspectableCard
          v-else-if="token.kind === 'card'"
          class="battle-log-card"
          :card-id="token.card.id"
          :enabled="inspectable"
          side="right"
          :side-offset="50"
          :close-delay="0"
          :open-delay="0"
        >
          <span
            class="card"
            :class="{ 'is-opponent': isOpponent(token.card.player.id) }"
            @mouseenter="highlight(token.card.id)"
            @mouseleave="highlight(null)"
          >
            {{ token.card.name }}
          </span>
        </InspectableCard>
      </template>
    </span>
  </span>
</template>

<style scoped lang="postcss">
.battle-log-entry {
  display: flex;
  align-items: baseline;
  gap: var(--size-2);
}

.gutter {
  flex-shrink: 0;
  width: 1.25em;
  display: grid;
  place-items: center;
  align-self: start;
  padding-block-start: 0.1em;
}

.icon {
  color: var(--log-icon-color, var(--log-accent));
}

.tokens {
  min-width: 0;
}

.card,
.player-name {
  font-weight: var(--font-weight-7);
  color: var(--log-ally);
  &.is-opponent {
    color: var(--log-enemy);
  }
}

.card {
  cursor: help;
  text-decoration: underline dotted transparent;
  text-underline-offset: 3px;
  transition: text-decoration-color 0.15s;
  &:hover {
    text-decoration-color: currentColor;
  }
}

.stat {
  font-weight: var(--font-weight-7);
  &.damage {
    color: var(--log-damage);
  }
  &.heal {
    color: var(--log-heal);
  }
  &.exp,
  &.vp {
    color: var(--log-gold);
  }
}

:deep(.battle-log-card) {
  display: inline;
}
</style>
