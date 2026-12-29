import type { TutorialMission } from '.';
import type { TutorialRule } from '../client/tutorial/useTutorial';

/** What the missions explain, in order, to read it again in the last one. */
export const getRulesOf = (missions: TutorialMission[]): TutorialRule[] =>
  missions
    .flatMap(({ options }) => options.steps.flatMap(step => step.textBoxes))
    .flatMap(({ rule, text }) =>
      rule && typeof text === 'string' ? { title: rule, text } : []
    );

export const makeTutorialDeck = (deck: Array<[string, number]>) => {
  return deck.flatMap(([cardId, count]) =>
    Array(count).fill({ blueprintId: cardId, isFoil: false })
  );
};
