<script setup lang="ts">
import InspectableCard from '@/card/components/InspectableCard.vue';
import { Icon } from '@iconify/vue';
import type { BattleLogEntry } from '../composables/useBattleLog';
import { useMyPlayer } from '../composables/useGameClient';
import { useBattleLogHighlight } from '../composables/useBattleLogHighlight';
import { useCardStillSprite } from '../composables/useCardStillSprite';
import { useBattleLogCardVisibility } from '../composables/useBattleLogCardVisibility';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';

const { entry } = defineProps<{ entry: BattleLogEntry }>();
const emit = defineEmits<{ click: [] }>();

const cardKind = computed(() => entry.subjectCard?.kind);
const myPlayer = useMyPlayer();
const sprite = useCardStillSprite(
  () => entry.subjectCard,
  1,
  ctx =>
    cardKind.value === CARD_KINDS.MINION
      ? { x: -ctx.frameSize.x / 5, y: -ctx.frameSize.y / 5 }
      : { x: 0, y: 0 }
);

const { isHidden } = useBattleLogCardVisibility();

const label = computed(() =>
  entry.tokens
    .map((token, index) => {
      if (token.kind === 'card' && isHidden(token.card)) {
        return index === 0 ? 'A hidden card' : 'a hidden card';
      }
      if (token.kind === 'card') return token.card.name;
      if (token.kind === 'player') return token.player.name;
      return token.text;
    })
    .join(' ')
);

const highlightedCardId = useBattleLogHighlight();
const highlight = (cardId: string | null) => {
  highlightedCardId.value = cardId;
};
onUnmounted(() => {
  if (highlightedCardId.value === entry.subjectCard?.id) highlight(null);
});
</script>

<template>
  <InspectableCard
    v-if="entry.subjectCard"
    :card-id="entry.subjectCard.id"
    side="right"
    :side-offset="16"
    :close-delay="0"
    :open-delay="0"
  >
    <button
      class="recent-action"
      :class="entry.playerId === myPlayer?.id ? 'is-ally' : 'is-enemy'"
      :aria-label="label"
      @mouseenter="highlight(entry.subjectCard.id)"
      @mouseleave="highlight(null)"
      @click="emit('click')"
    >
      <span v-if="sprite" class="sprite" :style="sprite" />
      <Icon v-else icon="mdi:help" class="face-down" />
      <span class="action-icon">
        <Icon v-if="entry.icon" :icon="entry.icon" />
      </span>
    </button>
  </InspectableCard>
</template>

<style scoped lang="postcss">
.is-ally {
  --log-stripe: var(--log-ally);
}
.is-enemy {
  --log-stripe: var(--log-enemy);
}

.recent-action {
  --tile-size: 80px;
  position: relative;
  width: var(--tile-size);
  height: var(--tile-size);
  display: grid;
  place-items: center;
  overflow: hidden;
  border: solid 2px var(--log-stripe);
  border-radius: var(--radius-2);
  background: hsl(0 0% 0% / 0.5);
  box-shadow: 0 2px 8px black;
  transition:
    translate 0.15s,
    box-shadow 0.15s;

  &:hover {
    translate: 0 -3px;
    box-shadow:
      0 4px 12px black,
      0 0 10px hsl(from var(--log-stripe) h s l / 0.6);
  }
}

.sprite {
  width: var(--sprite-width);
  height: var(--sprite-height);
  background-image: var(--sprite-image);
  background-position: var(--sprite-position);
  background-size: var(--sprite-size);
  background-repeat: no-repeat;
  image-rendering: pixelated;
}

.face-down {
  font-size: var(--font-size-6);
  color: var(--log-muted);
}

.action-icon {
  position: absolute;
  left: 2px;
  bottom: 2px;
  width: 1.6rem;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: var(--radius-round);
  background: var(--log-stripe);
  color: white;
  font-size: var(--font-size-1);
  box-shadow: 0 0 0 2px black;
}
</style>
