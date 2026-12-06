<script setup lang="ts">
import InspectableCard from '@/card/components/InspectableCard.vue';
import { Icon } from '@iconify/vue';
import type {
  BattleLogEntry,
  LoggedInputType
} from '../composables/useBattleLog';
import { useMyPlayer } from '../composables/useGameClient';
import { useBattleLogHighlight } from '../composables/useBattleLogHighlight';
import { useCardStillSprite } from '../composables/useCardStillSprite';
import { useBattleLogCardVisibility } from '../composables/useBattleLogCardVisibility';

const SPRITE_SCALE = 2;

const { entry, inspectable = true } = defineProps<{
  entry: BattleLogEntry;
  inspectable?: boolean;
}>();

const myPlayer = useMyPlayer();
const { isHidden } = useBattleLogCardVisibility();
const isOpponent = (playerId: string) => playerId !== myPlayer.value?.id;

const highlightedCardId = useBattleLogHighlight();
const highlight = (cardId: string | null) => {
  highlightedCardId.value = cardId;
};
// Log lines show the sprite of the acting card for these actions only
const SPRITE_INPUTS = new Set<LoggedInputType>([
  'declareAttack',
  'move',
  'score',
  'declareUseCardAbility'
]);
const sprite = useCardStillSprite(
  () =>
    entry.inputType && SPRITE_INPUTS.has(entry.inputType)
      ? entry.subjectCard
      : undefined,
  SPRITE_SCALE
);

onUnmounted(() => {
  if (
    entry.tokens.some(
      t => t.kind === 'card' && t.card.id === highlightedCardId.value
    )
  ) {
    highlight(null);
  }
});
</script>

<template>
  <span class="battle-log-entry" :class="{ 'has-sprite': sprite }">
    <span v-if="sprite" class="sprite" :style="sprite" aria-hidden="true" />
    <span class="gutter" aria-hidden="true">
      <Icon v-if="entry.icon" :icon="entry.icon" class="icon" />
    </span>
    <span class="tokens">
      <template v-for="(token, index) in entry.tokens" :key="index">
        <template v-if="index > 0">{{ ' ' }}</template>
        <template v-if="token.kind === 'text'">{{ token.text }}</template>

        <span
          v-else-if="token.kind === 'stat'"
          class="stat"
          :class="token.tone"
        >
          {{ token.text }}
        </span>

        <span
          v-else-if="token.kind === 'player'"
          class="player-name"
          :class="{ 'is-opponent': isOpponent(token.player.id) }"
        >
          {{ token.player.name }}
        </span>

        <template
          v-else-if="token.kind === 'card' && isHidden(token.card)"
        >
          {{ index === 0 ? 'A hidden card' : 'a hidden card' }}
        </template>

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

.battle-log-entry.has-sprite {
  padding-inline-end: var(--size-8);
}

/* positioned against the closest positioned ancestor: the list item */
.sprite {
  position: absolute;
  /* sprite frames have empty margins around the character */
  right: calc(var(--sprite-width) * -0.35);
  top: 50%;
  translate: 0 -58%;
  width: var(--sprite-width);
  height: var(--sprite-height);
  background-image: var(--sprite-image);
  background-position: var(--sprite-position);
  background-size: var(--sprite-size);
  background-repeat: no-repeat;
  image-rendering: pixelated;
  mask-image: linear-gradient(to left, black 40%, transparent 75%);
  opacity: 0.8;
  pointer-events: none;
}

.gutter {
  flex-shrink: 0;
  width: 1.6em;
  height: 1.4em;
  display: grid;
  place-items: center;
  align-self: start;
}

.icon {
  font-size: 1.35em;
  color: var(--log-icon-color, var(--log-accent));
}

.gutter,
.tokens {
  position: relative;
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
