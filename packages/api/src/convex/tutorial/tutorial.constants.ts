// The mandatory onboarding missions, in order (docs/tutorial-rework.md).
// The client defines the missions themselves under the same ids.
export const TUTORIAL_MISSION_IDS = [
  'basics',
  'steel-and-shadow',
  'supply-lines',
  'two-fronts',
  'artifacts-and-secrets',
  'final-clash'
] as const;

export type TutorialMissionId = (typeof TUTORIAL_MISSION_IDS)[number];

export const isTutorialMissionId = (id: string): id is TutorialMissionId =>
  (TUTORIAL_MISSION_IDS as readonly string[]).includes(id);
