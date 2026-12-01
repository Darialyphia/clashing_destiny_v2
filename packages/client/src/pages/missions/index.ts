import type { UseTutorialOptions } from '../client/tutorial/useTutorial';
import { basicsTutorial } from './basics';

export type TutorialMission = {
  id: string;
  name: string;
  options: UseTutorialOptions;
  // id of the mission offered to the player once this one is won
  nextMission?: string;
};

// Resources, Artifacts & Secrets and Locations are unlisted until they are rewritten
// for hand-based mana (see docs/adr/0001-hand-based-mana.md)
export const missions = [basicsTutorial];
