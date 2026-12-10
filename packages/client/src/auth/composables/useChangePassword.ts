import { api } from '@game/api';
import { useAuthedMutation } from './useAuth';

export const useChangePassword = (onSuccess?: () => void) =>
  useAuthedMutation(api.auth.changePassword, { onSuccess });
