import type { Game } from '../game/game';
import type { AnyCard } from '../card/entities/card.entity';
import type { SelectingCardOnBoardAiHint } from '../game/interactions/selecting-cards-on-board.interaction';
import { AI_SCORE } from './ai-score';

/**
 * how a card's effect chooses its target (a spell, an ability...)
 * the same definition scores using the effect (its best target) and picking the target once it is used,
 * so the AI only uses an effect when it has a target worth it, then picks that target
 */
export type CardTargeting<TCard, T extends AnyCard> = {
  // the targets the effect could be used on: must match its targeting rules
  getCandidates: (game: Game, card: TCard) => T[];
  // the worth of the effect on a target, for the card's owner
  evaluate: (game: Game, card: TCard, target: T) => number;
};

/**
 * the worth of the effect on its best target, PASS if it has none
 */
export const evaluateBestTarget = <TCard, T extends AnyCard>(
  game: Game,
  card: TCard,
  targeting: CardTargeting<TCard, T>
) => {
  const values = targeting
    .getCandidates(game, card)
    .map(target => targeting.evaluate(game, card, target));
  return values.length ? Math.max(...values) : AI_SCORE.PASS;
};

/**
 * the target selection hint matching a targeting definition
 * the card using the effect is the selection's source
 */
export const pickTarget =
  <TCard, T extends AnyCard>(
    targeting: CardTargeting<TCard, T>
  ): SelectingCardOnBoardAiHint =>
  (candidate, game, _player, ctx) =>
    targeting.evaluate(game, ctx.source as unknown as TCard, candidate as T);
