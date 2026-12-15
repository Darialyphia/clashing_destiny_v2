import { useAuth, useAuthedMutation } from '@/auth/composables/useAuth';
import { useToast } from '@/ui/composables/useToast';
import { api } from '@game/api';

// tells the api the player is here, which gives the daily login reward once per UTC day
export const useCheckIn = () => {
  const { sessionId } = useAuth();
  const { add } = useToast();
  const { mutate } = useAuthedMutation(api.users.checkIn, {
    onSuccess({ dailyLoginReward }) {
      if (dailyLoginReward === null) return;
      add({
        title: 'Daily login reward',
        description: `You received ${dailyLoginReward.gold} gold and ${dailyLoginReward.premium} gems.`,
        variant: 'success'
      });
    }
  });

  watch(
    sessionId,
    id => {
      if (id) mutate({});
    },
    { immediate: true }
  );
};
