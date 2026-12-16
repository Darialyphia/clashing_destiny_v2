import type { Game } from '../game/game';
import type { AnyCard } from '../card/entities/card.entity';
import type { SpellCard } from '../card/entities/spell.entity';
import type { SelectingCardOnBoardAiHint } from '../game/interactions/selecting-cards-on-board.interaction';
import { AI_SCORE } from './ai-score';
import { evaluateCardValueInHand } from './evaluation';
import type { SpellPersona } from './hint-personas';

/**
 * a spell is worth what its effect is worth, scaled by how efficiently it uses the player's mana
 * an effect worth nothing or less is never played: it scores at or below passing
 */
export const spellPersona = (
  evaluateEffect: (game: Game, card: SpellCard) => number
): SpellPersona => ({
  shouldPlay: (game, card) =>
    evaluateCardValueInHand(game, card, evaluateEffect(game, card))
});

/**
 * how a targeted spell chooses its target
 * the same definition scores playing the spell (its best target) and picking the target once it is played,
 * so the AI only plays a spell when it has a target worth it, then picks that target
 */
export type SpellTargeting<T extends AnyCard> = {
  // the targets the spell could be played on: must match its targeting rules
  getCandidates: (game: Game, card: SpellCard) => T[];
  // the worth of the spell's effect on a target, for the spell's owner
  evaluate: (game: Game, card: SpellCard, target: T) => number;
};

/**
 * the worth of the spell's effect on its best target, PASS if it has none
 */
export const evaluateBestSpellTarget = <T extends AnyCard>(
  game: Game,
  card: SpellCard,
  targeting: SpellTargeting<T>
) => {
  const values = targeting
    .getCandidates(game, card)
    .map(target => targeting.evaluate(game, card, target));
  return values.length ? Math.max(...values) : AI_SCORE.PASS;
};

/**
 * for spells with a single target: worth its effect on the best target
 */
export const targetedSpellPersona = <T extends AnyCard>(
  targeting: SpellTargeting<T>
): SpellPersona =>
  spellPersona((game, card) => evaluateBestSpellTarget(game, card, targeting));

/**
 * the target selection hint matching a targeted spell persona
 * the spell being played is the selection's source
 */
export const pickSpellTarget =
  <T extends AnyCard>(targeting: SpellTargeting<T>): SelectingCardOnBoardAiHint =>
  (candidate, game, _player, ctx) =>
    targeting.evaluate(game, ctx.source as SpellCard, candidate as T);
