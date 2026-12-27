import { api } from '@game/api';
import {
  useAuth,
  useAuthedMutation,
  useAuthedQuery
} from '@/auth/composables/useAuth';
import { missions } from '@/pages/missions';
import { getOnboardingProgress } from './onboardingProgress';

/**
 * The account's progress through the mandatory tutorial missions.
 * `progress` is null while loading, when it couldn't be loaded, or when logged out.
 */
export const useOnboardingProgress = () => {
  const { sessionId } = useAuth();
  const isLoggedIn = computed(() => !!sessionId.value);

  const { data, error } = useAuthedQuery(
    api.tutorial.missionProgress,
    {},
    { enabled: isLoggedIn }
  );

  const progress = computed(() => {
    if (!isLoggedIn.value || !data.value) return null;
    return getOnboardingProgress(missions, data.value.completedMissionIds);
  });

  return { progress, error };
};

/**
 * Records a mission as done for the account, whether it was won or skipped.
 * Resolves to false when recording failed. Logged out, nothing is recorded and it resolves to true.
 */
export const useCompleteMission = () => {
  const { sessionId } = useAuth();
  const { mutate, isLoading } = useAuthedMutation(api.tutorial.completeMission);

  return {
    isLoading,
    completeMission: async (missionId: string): Promise<boolean> => {
      if (!sessionId.value) return true;
      // the mutation resolves to undefined when it failed
      const result = await mutate({ missionId });
      return !!result?.success;
    }
  };
};

/**
 * Records every mission as done for the account, ending onboarding.
 * Resolves to false when recording failed.
 */
export const useSkipTutorial = () => {
  const { mutate, isLoading } = useAuthedMutation(api.tutorial.skipTutorial);

  return {
    isLoading,
    skipTutorial: async (): Promise<boolean> => {
      // the mutation resolves to undefined when it failed
      const result = await mutate({});
      return !!result?.success;
    }
  };
};
