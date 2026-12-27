/** Shared by the cards that are played without choosing a target, so they can be recognized (see SpellCard.hasTargets). */
export const noTargets = () =>
  Promise.resolve({
    cancelled: false as const,
    result: { cards: [], spaces: [], effect: null }
  });
