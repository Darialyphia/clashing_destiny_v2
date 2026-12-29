import {
  api,
  CONTEST_STATES,
  CONTEST_VOTES_PER_PLAYER,
  type ContestSubmission
} from '@game/api';
import { useAuthedMutation, useAuthedQuery } from '@/auth/composables/useAuth';
import { useConvexQuery } from '@/convex/composables';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';

/** The contest that is going on, null when there is none and undefined while loading. */
export const useContest = () => {
  const { data: contest } = useConvexQuery(api.contests.current, {});
  return { contest };
};

export const useContestSubmissions = () => {
  const { data: submissions, error } = useConvexQuery(
    api.contests.submissions,
    {}
  );
  return { submissions, error };
};

/** The best cards, the first place first. There is none before the contest is finished. */
export const useContestResults = () => {
  const { contest } = useContest();
  const { data: results } = useConvexQuery(
    api.contests.results,
    {},
    {
      enabled: computed(() => contest.value?.state === CONTEST_STATES.FINISHED)
    }
  );
  return { results };
};

/** The player's own card and votes. */
export const useMyContestEntry = () => {
  const { data: entry, error } = useAuthedQuery(api.contests.myEntry, {});
  return { entry, error };
};

export const useContestVotes = () => {
  const { contest } = useContest();
  const { submissions } = useContestSubmissions();
  const { entry } = useMyContestEntry();
  const { add: addToast } = useToast();
  const { mutate, isLoading: isVoting } = useAuthedMutation(api.contests.vote, {
    onError: error =>
      addToast({
        title: 'Your vote wasn’t counted',
        description: getErrorMessage(error),
        variant: 'error'
      })
  });

  const isOpen = computed(
    () => contest.value?.state === CONTEST_STATES.JUDGING
  );
  const isVotedFor = (id: ContestSubmission['id']) =>
    !!entry.value?.votedIds.includes(id);
  const isMine = (id: ContestSubmission['id']) =>
    entry.value?.submission?.id === id;
  // the vote for a card that isn't there anymore can be given to another one
  const votesLeft = computed(
    () =>
      CONTEST_VOTES_PER_PLAYER -
      (submissions.value ?? []).filter(({ id }) => isVotedFor(id)).length
  );

  return {
    isOpen,
    isVoting,
    votesLeft,
    isVotedFor,
    isMine,
    canVoteFor: (id: ContestSubmission['id']) =>
      !!entry.value && !isMine(id) && (isVotedFor(id) || votesLeft.value > 0),
    toggleVote: (submissionId: ContestSubmission['id']) =>
      mutate({ submissionId, isVoted: !isVotedFor(submissionId) })
  };
};
