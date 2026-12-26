import { AIEvaluationInterceptorMixin } from '../ai/ai-evaluation-interceptor.mixin';
import { BATTLEFIELD_ZONES } from '../ai/evaluation';
import { getMinionsAt } from '../ai/minion-traits';
import type { Game } from '../game/game';
import type { Player } from '../player/player.entity';
import type { MinionCard } from './entities/minion.entity';

/**
 * Minions with a bonus at a battlefield while they have no allies there
 * kept out of the card files: everything they export is registered as a card
 */

/**
 * whether a minion has, or would have, no allies at a battlefield
 */
export const isAloneAt = (
  card: MinionCard,
  zone: string | null | undefined,
  ignored?: MinionCard
) => {
  const battlefield = BATTLEFIELD_ZONES.find(candidate => candidate === zone);
  return (
    !!battlefield &&
    getMinionsAt(card.player, battlefield).every(
      minion => minion.equals(card) || (!!ignored && minion.equals(ignored))
    )
  );
};

/**
 * 1 if the minion gains its bonus by going to a zone, -1 if it loses it
 */
export const getAloneChange = (card: MinionCard, zone: string) =>
  Number(isAloneAt(card, zone)) - Number(isAloneAt(card, card.location));

/**
 * for the AI: an ally joining the minion takes the bonus away, and the last one leaving gives it back
 * evaluate returns the worth of the bonus for the player the evaluation is made for
 */
export const aloneBonusEvaluation = (
  game: Game,
  card: MinionCard,
  evaluate: (player: Player) => number
) =>
  new AIEvaluationInterceptorMixin<'move', MinionCard>(game, {
    key: 'move',
    interceptor: (value, { player, minion, space }) => {
      if (minion.equals(card) || !minion.isAlly(card)) return value;
      const isHere = minion.location === card.location;
      const willBeHere = space.position.zone === card.location;
      if (isHere === willBeHere || !isAloneAt(card, card.location, minion)) return value;
      return willBeHere ? value - evaluate(player) : value + evaluate(player);
    }
  });
