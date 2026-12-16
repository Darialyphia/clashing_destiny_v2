import type { Game } from '../game/game';
import type { AnyCard } from '../card/entities/card.entity';
import type { SpellCard } from '../card/entities/spell.entity';
import { evaluateCardValueInHand } from './evaluation';
import type { SpellPersona } from './hint-personas';
import { evaluateBestTarget, type CardTargeting } from './targeting';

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

export type SpellTargeting<T extends AnyCard> = CardTargeting<SpellCard, T>;

/**
 * for spells with a single target: worth its effect on the best target
 * pair it with pickTarget on the spell's target selection
 */
export const targetedSpellPersona = <T extends AnyCard>(
  targeting: SpellTargeting<T>
): SpellPersona =>
  spellPersona((game, card) => evaluateBestTarget(game, card, targeting));
