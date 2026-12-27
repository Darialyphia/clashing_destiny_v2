import { lobbyRoute } from '@/shared/composables/useHomeRoute';
import { useToast } from '@/ui/composables/useToast';
import {
  useAcceptChallenge,
  useAcknowledgeDeclinedChallenge,
  useDeclineChallenge,
  useFriendlyChallenges,
  useIsBusy
} from './useFriends';

const incomingChallengeToastKey = (challengeId: string) =>
  `friendly-challenge:${challengeId}`;

/**
 * Turns the player's friendly challenges into notifications, wherever they are in the client:
 * - incoming challenges get a toast, unless the UI shows them itself, that stays until it is answered, dismissed or the challenge is no longer pending.
 *   They are held back while the player is busy, and shown again once they are free.
 * - when an outgoing challenge is accepted, the challenger is taken to its lobby.
 * - when an outgoing challenge is declined, the challenger is told once.
 */
export const useFriendlyChallengeNotifications = ({
  areIncomingToasted = true
} = {}) => {
  const { data: challenges } = useFriendlyChallenges();
  const isBusy = useIsBusy();
  const { add: addToast, removeByKey } = useToast();
  const router = useRouter();
  const route = useRoute();

  const { mutate: accept } = useAcceptChallenge();
  const { mutate: decline } = useDeclineChallenge();
  const { mutate: acknowledgeDecline } = useAcknowledgeDeclinedChallenge();

  // incoming challenges already notified, so a dismissed toast doesn't come back
  const notifiedIncomingIds = new Set<string>();
  const handledAcceptedIds = new Set<string>();
  const handledDeclinedIds = new Set<string>();

  const clearIncomingToasts = () => {
    notifiedIncomingIds.forEach(id =>
      removeByKey(incomingChallengeToastKey(id))
    );
    notifiedIncomingIds.clear();
  };

  watch(
    [challenges, isBusy],
    () => {
      if (!challenges.value) return;

      if (isBusy.value || !areIncomingToasted) {
        clearIncomingToasts();
      } else {
        const incomingIds = new Set<string>(
          challenges.value.incoming.map(c => c.id)
        );
        notifiedIncomingIds.forEach(id => {
          if (incomingIds.has(id)) return;
          removeByKey(incomingChallengeToastKey(id));
          notifiedIncomingIds.delete(id);
        });

        challenges.value.incoming.forEach(challenge => {
          if (notifiedIncomingIds.has(challenge.id)) return;
          notifiedIncomingIds.add(challenge.id);
          addToast({
            key: incomingChallengeToastKey(challenge.id),
            title: `${challenge.challenger.username} challenges you!`,
            duration: Infinity,
            icon: 'game-icons:crossed-swords',
            actions: [
              {
                label: 'Accept',
                onClick: () => accept({ challengeId: challenge.id })
              },
              {
                label: 'Decline',
                variant: 'error',
                onClick: () => decline({ challengeId: challenge.id })
              }
            ]
          });
        });
      }

      challenges.value.accepted.forEach(challenge => {
        if (handledAcceptedIds.has(challenge.id)) return;
        handledAcceptedIds.add(challenge.id);

        const destination = lobbyRoute(challenge.lobbyId);
        const isAlreadyInLobby =
          router.resolve(destination).fullPath === route.fullPath;
        if (isAlreadyInLobby) return;

        addToast({
          title: `${challenge.challenged.username} accepted your challenge`,
          variant: 'success'
        });
        router.push(destination);
      });

      challenges.value.declined.forEach(challenge => {
        if (handledDeclinedIds.has(challenge.id)) return;
        handledDeclinedIds.add(challenge.id);

        addToast({
          title: `${challenge.challenged.username} declined your challenge`
        });
        acknowledgeDecline({ challengeId: challenge.id });
      });
    },
    { immediate: true }
  );

  onUnmounted(clearIncomingToasts);
};
