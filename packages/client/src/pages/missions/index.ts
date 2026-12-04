import type { UseTutorialOptions } from '../client/tutorial/useTutorial';
import { basicsTutorial } from './basics';
import { steelAndShadowTutorial } from './steel-and-shadow';

export type TutorialMission = {
  id: string;
  name: string;
  options: UseTutorialOptions;
  // id of the mission offered to the player once this one is won
  nextMission?: string;
};

// the missions of docs/tutorial-plan.md, in order. Missions 3 to 5 are not written yet
export const missions = [basicsTutorial, steelAndShadowTutorial];
