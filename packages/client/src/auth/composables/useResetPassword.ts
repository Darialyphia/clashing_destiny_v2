import { api } from '@game/api';
import { useAuth, useAuthedMutation } from './useAuth';

export const useResetPassword = (onSuccess?: () => void) => {
  const { sessionId } = useAuth();

  return useAuthedMutation(api.auth.resetPassword, {
    onSuccess() {
      // the reset signs out every session, this device's included
      sessionId.value = null;
      onSuccess?.();
    }
  });
};
