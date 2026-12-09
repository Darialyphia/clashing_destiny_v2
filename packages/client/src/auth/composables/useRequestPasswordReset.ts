import { api } from '@game/api';
import { useAuthedMutation } from './useAuth';

export const useRequestPasswordReset = (onSuccess?: () => void) => {
  return useAuthedMutation(api.auth.requestPasswordReset, {
    onSuccess() {
      onSuccess?.();
    }
  });
};
