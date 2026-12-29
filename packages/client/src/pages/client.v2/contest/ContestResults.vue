<script setup lang="ts">
import type { ContestSubmission } from '@game/api';
import { useStage } from '@/client-v2/composables/useStage';
import { designBlueprint } from '@/contest/card-design';
import { useContestResults } from '@/contest/composables/useContest';
import CardTile from '../collection/CardTile.vue';

/** The rewarded cards, the winner first. */
const { rewards } = defineProps<{ rewards: string[] }>();
const emit = defineEmits<{ inspect: [id: ContestSubmission['id']] }>();

const { scale, isCompact } = useStage();
const { results } = useContestResults();
const cards = computed(() =>
  results.value?.map(({ card, ...result }) => ({
    ...result,
    blueprint: designBlueprint(result.id, card)
  }))
);
</script>

<template>
  <p v-if="cards && !cards.length" class="empty">No card was submitted.</p>
  <ol
    v-else
    class="results scroll"
    :style="{ '--pixel-scale': (isCompact ? 1.35 : 1.85) * scale }"
  >
    <li
      v-for="(result, index) in cards"
      :key="result.id"
      data-in
      :style="{ '--i': index * 3 }"
      :class="{ 'is-winner': result.place === 1 }"
    >
      <strong class="place">{{ result.place }}</strong>
      <CardTile :card="result.blueprint" @click="emit('inspect', result.id)" />
      <span class="author">by {{ result.author.username }}</span>
      <span class="votes">
        {{ result.votes }} {{ result.votes === 1 ? 'vote' : 'votes' }}
      </span>
      <span v-if="rewards[index]" class="reward">{{ rewards[index] }}</span>
    </li>
  </ol>
</template>

<style scoped lang="postcss">
.results {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 2rem 1.2rem;
  padding: 1rem 0.5rem 3rem;
  list-style: none;
  > li {
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 0.2rem;
    max-width: calc(var(--card-v3-width) * var(--pixel-scale));
    text-align: center;
    font-size: 1.15rem;
  }
}
.is-winner {
  .place {
    font-size: 4.4rem;
    color: #ffe28a;
  }
  .card-tile {
    filter: drop-shadow(0 0 1.6rem #ffe28a99);
  }
}
.place {
  display: grid;
  align-items: end;
  /* the size of the first one: the cards are on one line */
  height: 4.4rem;
  font: 800 3rem/1 var(--display);
  color: var(--gold);
}
.author {
  margin-top: 0.5rem;
  font-weight: 700;
}
.votes {
  color: var(--soft);
}
.reward {
  color: var(--gold);
}
.empty {
  padding-top: 6rem;
  font-size: 1.4rem;
  text-align: center;
  color: var(--soft);
}
</style>
