import type { UseTutorialOptions } from '../client/tutorial/useTutorial';
import { basicsTutorial } from './basics';
import { steelAndShadowTutorial } from './steel-and-shadow';
import { supplyLinesTutorial } from './supply-lines';
import { twoFrontsTutorial } from './two-fronts';
import { finalClashTutorial } from './final-clash';

export type TutorialMission = {
  id: string;
  name: string;
  // one line pitching the mission, shown in the onboarding overlay
  tagline: string;
  options: UseTutorialOptions;
  // id of the mission offered to the player once this one is won
  nextMission?: string;
};

// the missions of docs/tutorial-plan.md, in order
export const missions = [
  basicsTutorial,
  steelAndShadowTutorial,
  supplyLinesTutorial,
  twoFrontsTutorial,
  finalClashTutorial
];
