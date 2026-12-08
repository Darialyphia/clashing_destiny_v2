type Mission = { id: string; name: string };

export type OnboardingProgress<T extends Mission> = {
  missions: Array<T & { isCompleted: boolean }>;
  completedCount: number;
  // the first mission not done yet, in mission order
  nextMission: T | undefined;
  isComplete: boolean;
};

export const getOnboardingProgress = <T extends Mission>(
  missions: T[],
  completedMissionIds: string[]
): OnboardingProgress<T> => {
  const withStatus = missions.map(mission => ({
    ...mission,
    isCompleted: completedMissionIds.includes(mission.id)
  }));
  const nextMission = withStatus.find(m => !m.isCompleted);

  return {
    missions: withStatus,
    completedCount: withStatus.filter(m => m.isCompleted).length,
    nextMission,
    isComplete: !nextMission
  };
};
