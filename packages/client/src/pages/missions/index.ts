import type { UseTutorialOptions } from '../client/tutorial/useTutorial';
import { basicsTutorial } from './the-battlefield';
import { cardsAndManaTutorial } from './cards-and-mana';
import { moreManaLessManaTutorial } from './more-mana-less-mana';
import { twoBattlefieldsTutorial } from './two-battlefields';
import { artifactsAndSecretsTutorial } from './artifacts-and-secrets';
import { finalClashTutorial } from './final-clash';

export type TutorialMission = {
  id: string;
  name: string;
  // the art of a location card, which shows where the mission takes place
  location: string;
  // one line pitching the mission
  tagline: string;
  options: UseTutorialOptions;
  // id of the mission offered to the player once this one is won
  nextMission?: string;
};

// in order, see docs/tutorial-rework.md
export const missions = [
  basicsTutorial,
  cardsAndManaTutorial,
  moreManaLessManaTutorial,
  twoBattlefieldsTutorial,
  artifactsAndSecretsTutorial,
  finalClashTutorial
];
