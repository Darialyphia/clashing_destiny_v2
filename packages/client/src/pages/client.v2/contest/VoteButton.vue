<script setup lang="ts">
import type { ContestSubmission } from '@game/api';
import { useStage } from '@/client-v2/composables/useStage';
import { useContestVotes } from '@/contest/composables/useContest';

const { submissionId } = defineProps<{
  submissionId: ContestSubmission['id'];
}>();

const { playSound } = useStage();
const { isVoting, isMine, isVotedFor, canVoteFor, toggleVote } =
  useContestVotes();

const vote = () => {
  playSound(isVotedFor(submissionId) ? 'cancel-interaction' : 'whoosh3');
  void toggleVote(submissionId);
};
</script>

<template>
  <span v-if="isMine(submissionId)" class="mine">Your card</span>
  <button
    v-else
    class="btn px-cut"
    :class="{ 'is-main': isVotedFor(submissionId) }"
    :aria-pressed="isVotedFor(submissionId)"
    :disabled="isVoting || !canVoteFor(submissionId)"
    @click="vote"
  >
    <span
      :class="isVotedFor(submissionId) ? 'i-mdi-heart' : 'i-mdi-heart-outline'"
    />
    {{ isVotedFor(submissionId) ? 'Voted' : 'Vote' }}
  </button>
</template>

<style scoped lang="postcss">
.mine {
  font-weight: 700;
  color: var(--gold);
}
</style>
