import type { Friends } from '@game/api';
import {
  useAcceptChallenge,
  useCancelChallenge,
  useDeclineChallenge,
  useFriendlyChallenges,
  useIsBusy,
  useSendChallenge
} from '@/friend/composables/useFriends';

export type Friend = Friends[number];

/** The challenge between the player and a friend: sent, received or still to send. */
export const useFriendChallenge = (friend: MaybeRefOrGetter<Friend>) => {
  const { data: challenges } = useFriendlyChallenges();
  const received = computed(() =>
    challenges.value?.incoming.find(
      ({ challenger }) => challenger.id === toValue(friend).id
    )
  );
  const sent = computed(() =>
    challenges.value?.outgoing.find(
      ({ challenged }) => challenged.id === toValue(friend).id
    )
  );

  const isBusy = useIsBusy();
  /** what keeps the player from playing with them now */
  const obstacle = computed(() => {
    if (isBusy.value) return 'You are in a lobby, in the queue or in a game';
    const { isInGame, username } = toValue(friend);
    return isInGame ? `${username} is in a game` : null;
  });

  const { mutate: send, isLoading: isSending } = useSendChallenge();
  const { mutate: cancel, isLoading: isCancelling } = useCancelChallenge();
  const { mutate: accept, isLoading: isAccepting } = useAcceptChallenge();
  const { mutate: decline, isLoading: isDeclining } = useDeclineChallenge();

  return {
    received,
    sent,
    isBusy,
    obstacle,
    isWaiting: computed(
      () =>
        isSending.value ||
        isCancelling.value ||
        isAccepting.value ||
        isDeclining.value
    ),
    challenge: () => send({ challengedUserId: toValue(friend).id }),
    takeBack: () => cancel({ challengeId: sent.value!.id }),
    accept: () => accept({ challengeId: received.value!.id }),
    decline: () => decline({ challengeId: received.value!.id })
  };
};

export const describeStatus = ({ isInGame, isOnline }: Friend) => {
  if (isInGame) return 'In a game';
  return isOnline ? 'Online' : 'Offline';
};
