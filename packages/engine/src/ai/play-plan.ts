import type { Game } from '../game/game';
import type { AnyCard } from '../card/entities/card.entity';
import { vp } from './ai-score';
import { needsFollowUpActions } from './evaluation';
import { isMinion } from '../card/card-utils';

/**
 * Which cards to play this turn
 * a card is not scored alone: the mana it takes could go to other cards, so the AI looks for the set of cards
 * worth the most together with the mana there is, and plays the cards of that set first
 */

// every card played after the first is one more action, handing the initiative back to the opponent:
// the turn may end before the whole set is played
export const EXTRA_PLAY_ACTION_COST = vp(0.1);

// keeps the order of the plays: the card to play first scores this much above the other cards of the best set,
// and a card left out of it at least this much below them
const PLAN_ORDER_MARGIN = 1;

/**
 * when a card wants to be played among the cards played this turn, whatever their worth:
 * - EARLY: it gains from the cards played after it (a minion growing when allies are summoned)
 * - LATE: its effect would be wasted now, the cards played before it may give it something to do
 *   (an On Enter destroying or buffing an ally, with no ally to use it on yet)
 */
export const PLAY_TIMING = {
  EARLY: 1,
  ANY: 0,
  LATE: -1
} as const;

const getPlayTiming = (game: Game, card: AnyCard) =>
  isMinion(card) ? card.blueprint.aiHints.getPlayTiming(game, card) : PLAY_TIMING.ANY;

// trying every set of cards stays cheap for a hand: past this many cards, only the most valuable ones are considered
const MAX_PLAN_CANDIDATES = 12;

export type PlayCandidate = {
  card: AnyCard;
  // what playing the card is worth on its own
  value: number;
  // the mana it takes
  cost: number;
};

export type PlayPlan = {
  // the cards worth playing this turn, with the mana there is, at the best total worth
  cards: AnyCard[];
  value: number;
  // for each card worth playing, by id: the worth of the best set it is part of
  bestValueWith: Map<string, number>;
};

/**
 * the set of cards worth the most together, within the mana there is
 * a set is worth the sum of its cards, less the cost of the extra actions it takes
 * cards worth nothing or less are never part of it
 */
export const getBestPlayPlan = (candidates: PlayCandidate[], mana: number): PlayPlan => {
  const worthPlaying = candidates
    .filter(candidate => candidate.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, MAX_PLAN_CANDIDATES);

  let bestMask = 0;
  let bestValue = 0;
  const bestValueWith = new Map<string, number>();

  for (let mask = 1; mask < 1 << worthPlaying.length; mask++) {
    const cards = worthPlaying.filter((_, index) => mask & (1 << index));
    const cost = cards.reduce((total, candidate) => total + candidate.cost, 0);
    if (cost > mana) continue;

    const value =
      cards.reduce((total, candidate) => total + candidate.value, 0) -
      EXTRA_PLAY_ACTION_COST * (cards.length - 1);
    if (value > bestValue) {
      bestValue = value;
      bestMask = mask;
    }
    for (const { card } of cards) {
      bestValueWith.set(
        card.id,
        Math.max(bestValueWith.get(card.id) ?? -Infinity, value)
      );
    }
  }

  return {
    cards: worthPlaying
      .filter((_, index) => bestMask & (1 << index))
      .map(candidate => candidate.card),
    value: bestValue,
    bestValueWith
  };
};

/**
 * the score of playing each card, by card id, on the scale of the other moves (its own worth):
 * - a card of the best set is worth its value; the one to play first is raised above the best value in the set,
 *   so it comes before the others: by its play timing, then a minion that still has to move and act this turn,
 *   then the most valuable card
 * - a card left out of it loses what choosing it would cost the set, and always scores below the cards of the set
 * - a card worth nothing or less keeps its value
 */
export const scorePlays = (
  game: Game,
  candidates: PlayCandidate[],
  plan: PlayPlan
): Map<string, number> => {
  const scores = new Map<string, number>();
  const valueOf = new Map(
    candidates.map(candidate => [candidate.card.id, candidate.value])
  );

  const planCards = plan.cards
    .map(card => ({
      card,
      value: valueOf.get(card.id)!,
      timing: getPlayTiming(game, card),
      needsFollowUp: needsFollowUpActions(game, card)
    }))
    .sort(
      (a, b) =>
        b.timing - a.timing ||
        Number(b.needsFollowUp) - Number(a.needsFollowUp) ||
        b.value - a.value
    );
  const bestPlanCardValue = Math.max(...planCards.map(({ value }) => value));
  planCards.forEach(({ card, value }, index) => {
    const isFirst = index === 0 && planCards.length > 1;
    scores.set(card.id, isFirst ? bestPlanCardValue + PLAN_ORDER_MARGIN : value);
  });
  const lowestPlanScore = Math.min(...scores.values());

  for (const { card, value } of candidates) {
    if (scores.has(card.id)) continue;
    const bestValueWith = plan.bestValueWith.get(card.id);
    if (value <= 0 || bestValueWith === undefined) {
      scores.set(card.id, value);
      continue;
    }
    const regret = plan.value - bestValueWith;
    scores.set(card.id, Math.min(value - regret, lowestPlanScore - PLAN_ORDER_MARGIN));
  }

  return scores;
};
