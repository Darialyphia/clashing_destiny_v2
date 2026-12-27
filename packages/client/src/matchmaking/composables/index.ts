import { useAuthedMutation } from '@/auth/composables/useAuth';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import { api } from '@game/api';

export const useJoinMatchmaking = () => {
  return useAuthedMutation(api.matchmaking.join);
};

// re-queues with the deck and in the queue of a finished matchmaking game
export const usePlayAgain = () => {
  const router = useRouter();
  const homeRoute = useHomeRoute();
  const { add } = useToast();
  return useAuthedMutation(api.matchmaking.playAgain, {
    onSuccess() {
      // the home of the UI revamp shows the queue itself
      router.push(
        homeRoute.value.name === 'ClientV2Home'
          ? homeRoute.value
          : { name: 'Matchmaking' }
      );
    },
    onError(error) {
      add({
        title: 'Could not join matchmaking',
        description: getErrorMessage(error),
        variant: 'error'
      });
    }
  });
};

export const useLeaveMatchmaking = () => {
  return useAuthedMutation(api.matchmaking.leave);
};
