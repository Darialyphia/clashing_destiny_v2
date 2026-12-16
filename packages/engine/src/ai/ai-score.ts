/**
 * The single unit every AI evaluator and card aiHint is expressed in.
 * Scores from different evaluators are compared directly, so they must all use these anchors.
 * Ratios meant to scale a score (mana efficiency, risk discounts...) are not scores: keep them between 0 and 1.
 */
export const AI_SCORE = {
  // a one victory point swing in the player's favor
  VICTORY_POINT: 100,
  // one point of attack, commandment or hp of a minion on board
  STAT_POINT: 10,
  // passing without ending the turn: the baseline every other move must beat
  PASS: 0,
  // safety net: no move can be worth more (or less) than this many victory points
  MAX: 1000
} as const;

export const vp = (amount: number) => amount * AI_SCORE.VICTORY_POINT;

export const stats = (amount: number) => amount * AI_SCORE.STAT_POINT;

/**
 * bounds a move score to the AI_SCORE range
 * this catches buggy hints and evaluators, it is not meant to shape scores: it reports every time it kicks in
 */
export const clampAiScore = (
  score: number,
  onInvalid: (reason: string) => void
): number => {
  if (Number.isNaN(score)) {
    onInvalid('score is NaN');
    return -AI_SCORE.MAX;
  }
  if (score > AI_SCORE.MAX) {
    onInvalid(`score ${score} is above ${AI_SCORE.MAX}`);
    return AI_SCORE.MAX;
  }
  if (score < -AI_SCORE.MAX) {
    onInvalid(`score ${score} is below ${-AI_SCORE.MAX}`);
    return -AI_SCORE.MAX;
  }
  return score;
};
