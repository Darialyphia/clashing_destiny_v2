import { evaluateBestHeal } from './evaluation';
import type { MinionTrait } from './hint-personas';

/**
 * for minions that heal a minion when they enter the board:
 * playing the minion is worth more when there is a valuable heal to make
 * pair it with pickHealTarget on the heal's target selection so the AI heals the minion it played the card for
 */
export const healOnEnterTrait = (amount: number): MinionTrait => ({
  shouldPlay: (game, card, base) => base + evaluateBestHeal(game, card.player, amount)
});
