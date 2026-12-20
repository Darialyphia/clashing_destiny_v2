<script setup lang="ts">
import UiModal from '@/ui/components/UiModal.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import { isDefined } from '@game/shared';
import { useMyPlayer, usePlayer } from '../composables/useGameClient';
import type { InspectedPile } from '../composables/useInspectedPile';
import GameCard from './GameCard.vue';

const { playerId, pile } = defineProps<InspectedPile>();

const isOpened = defineModel<boolean>({ required: true });

const myPlayer = useMyPlayer();
const player = usePlayer(computed(() => playerId));

const title = computed(() => {
  const owner = player.value.equals(myPlayer.value)
    ? 'Your'
    : `${player.value.name}'s`;
  const name = pile === 'discardPile' ? 'Discard Pile' : 'Banish Pile';
  return `${owner} ${name}`;
});

// most recent first
const cards = computed(() => player.value[pile].filter(isDefined).toReversed());
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    :title="title"
    description="The most recent cards come first"
    :style="{ '--ui-modal-size': 'var(--size-lg)' }"
  >
    <div class="content" @click="isOpened = false">
      <h2 class="dual-text" :data-text="`${title} (${cards.length})`">
        {{ title }} ({{ cards.length }})
      </h2>
      <div v-if="cards.length" class="card-list fancy-scrollbar">
        <div v-for="card in cards" :key="card.id" @click.stop>
          <GameCard
            :card-id="card.id"
            :is-interactive="false"
            :pixel-scale="1.5"
          />
        </div>
      </div>
      <p v-else class="empty">There are no cards here yet.</p>
      <footer>
        <FancyButton text="Close" @click="isOpened = false" />
      </footer>
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.content {
  --pixel-scale: 1.5;
  max-height: 85dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: var(--size-6);
}

.card-list {
  overflow-y: auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--size-4);
  padding-block: var(--size-2);
}

h2 {
  text-align: center;
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-7);
}

.empty {
  text-align: center;
  font-size: var(--font-size-3);
  color: #d1b07d;
}

footer {
  display: flex;
  justify-content: center;
}
</style>
