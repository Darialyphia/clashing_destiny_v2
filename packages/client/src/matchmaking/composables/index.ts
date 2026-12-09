import { useAuthedMutation } from '@/auth/composables/useAuth';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import { api } from '@game/api';

export const useJoinMatchmaking = () => {
  return useAuthedMutation(api.matchmaking.join);
};

// re-queues with the deck and in the queue of a finished matchmaking game
export const usePlayAgain = () => {
  const router = useRouter();
  const { add } = useToast();
  return useAuthedMutation(api.matchmaking.playAgain, {
    onSuccess() {
      router.push({ name: 'Matchmaking' });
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
