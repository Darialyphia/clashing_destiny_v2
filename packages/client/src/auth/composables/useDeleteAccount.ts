import { api } from '@game/api';
import { useAuth, useAuthedMutation } from './useAuth';

export const useDeleteAccount = (onSuccess?: () => void) => {
  const { sessionId } = useAuth();

  return useAuthedMutation(api.users.deleteAccount, {
    onSuccess() {
      // the deletion signs out every session, this device's included
      sessionId.value = null;
      onSuccess?.();
    }
  });
};
