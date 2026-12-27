type Mission = { id: string; name: string };

// only completed missions and the next one are revealed to the player
export type MissionStatus = 'completed' | 'next' | 'locked';

export type OnboardingProgress<T extends Mission> = {
  missions: Array<T & { isCompleted: boolean; status: MissionStatus }>;
  completedCount: number;
  // the first mission not done yet, in mission order
  nextMission: T | undefined;
  isComplete: boolean;
};

// mission names read "Mission 1: The Outpost": the screens show the number apart
export const getMissionTitle = ({ name }: Mission) =>
  name.replace(/^Mission \d+:\s*/, '');

export const getOnboardingProgress = <T extends Mission>(
  missions: T[],
  completedMissionIds: string[]
): OnboardingProgress<T> => {
  const nextMission = missions.find(m => !completedMissionIds.includes(m.id));

  const withStatus = missions.map(mission => {
    const isCompleted = completedMissionIds.includes(mission.id);
    const status: MissionStatus = isCompleted
      ? 'completed'
      : mission === nextMission
        ? 'next'
        : 'locked';
    return { ...mission, isCompleted, status };
  });

  return {
    missions: withStatus,
    completedCount: withStatus.filter(m => m.isCompleted).length,
    nextMission,
    isComplete: !nextMission
  };
};
