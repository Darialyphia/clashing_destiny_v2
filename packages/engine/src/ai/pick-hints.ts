import { isMinion } from '../card/card-utils';
import type { SelectingCardOnBoardAiHint } from '../game/interactions/selecting-cards-on-board.interaction';
import { evaluateHeal } from './evaluation';

/**
 * target selection hints, in AI_SCORE units
 * a pick only happens if it scores above AI_SCORE.PASS: otherwise the AI cancels or commits the selection when it can
 */

/**
 * picks the minion whose heal is worth the most: never an enemy, never an undamaged minion
 */
export const pickHealTarget =
  (amount: number): SelectingCardOnBoardAiHint =>
  (card, game, player) =>
    isMinion(card) ? evaluateHeal(game, player, card, amount) : 0;
