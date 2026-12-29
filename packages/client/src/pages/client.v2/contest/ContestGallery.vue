<script setup lang="ts">
import { sortBy } from 'lodash-es';
import {
  CONTEST_STATES,
  CONTEST_VOTES_PER_PLAYER,
  type ContestSubmission
} from '@game/api';
import { useMe } from '@/auth/composables/useMe';
import { useStage } from '@/client-v2/composables/useStage';
import {
  useContest,
  useContestSubmissions,
  useContestVotes
} from '@/contest/composables/useContest';
import { designBlueprint } from '@/contest/card-design';
import { shuffleKey } from '@/contest/shuffle-key';
import CardGrid from '../collection/CardGrid.vue';
import CardTile from '../collection/CardTile.vue';
import VoteButton from './VoteButton.vue';

const emit = defineEmits<{ inspect: [id: ContestSubmission['id']] }>();

const { isCompact } = useStage();
const { data: me } = useMe();
const { contest } = useContest();
const { submissions, error } = useContestSubmissions();
const { isOpen, votesLeft, isMine } = useContestVotes();

// the last ones first, then in an order of the player's own: no card gets more votes for being at the top
const shown = computed(() => {
  const all = submissions.value ?? [];
  return contest.value?.state === CONTEST_STATES.SUBMITTING
    ? all.toReversed()
    : sortBy(all, ({ id }) => shuffleKey(`${me.value?.id}${id}`));
});
const cards = computed(() =>
  shown.value.map(({ id, card, author }) => ({
    id,
    author,
    blueprint: designBlueprint(id, card)
  }))
);
</script>

<template>
  <p v-if="isOpen" class="votes" role="status">
    <template v-if="votesLeft">
      You have
      <b>{{ votesLeft }}</b>
      of {{ CONTEST_VOTES_PER_PLAYER }} votes left
    </template>
    <template v-else>
      You used your {{ CONTEST_VOTES_PER_PLAYER }} votes. Take one back to
      change it.
    </template>
  </p>

  <p v-if="error" class="empty" role="alert">
    The cards could not be loaded. Reload the page to try again.
  </p>
  <p v-else-if="submissions && !cards.length" class="empty">
    No card yet. Be the first to submit one!
  </p>
  <CardGrid
    v-else
    v-slot="{ card }"
    class="gallery"
    :cards="cards"
    :card-scale="isCompact ? 1 : 2"
  >
    <CardTile :card="card.blueprint" @click="emit('inspect', card.id)" />
    <div class="caption">
      <span class="author">
        <template v-if="!isOpen && isMine(card.id)">Your card</template>
        <template v-else>by {{ card.author.username }}</template>
      </span>
      <VoteButton v-if="isOpen" :submission-id="card.id" />
    </div>
  </CardGrid>
</template>

<style scoped lang="postcss">
.votes {
  font-size: 1.3rem;
  color: var(--soft);
  b {
    color: var(--cyan);
  }
}
.empty {
  padding-top: 6rem;
  font-size: 1.4rem;
  text-align: center;
  color: var(--soft);
}
.gallery {
  --caption-height: 3.4rem;
}
.caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  width: calc(var(--card-v3-width) * var(--pixel-scale));
  height: var(--caption-height);
  font-size: 1.1rem;
}
.author {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--soft);
}
</style>
