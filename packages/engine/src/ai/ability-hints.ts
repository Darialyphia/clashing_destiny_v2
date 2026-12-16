import type { AbilityBlueprint } from '../card/card-blueprint';
import type { AbilityOwner } from '../card/entities/ability.entity';
import type { AnyCard } from '../card/entities/card.entity';
import { evaluateBestTarget, type CardTargeting } from './targeting';

type AbilityHints<TCard extends AbilityOwner> = AbilityBlueprint<
  TCard,
  AnyCard
>['aiHints'];

/**
 * for abilities with a single target: worth using on the best target
 * pair it with pickTarget on the ability's target selection
 */
export const targetedAbilityHints = <TCard extends AbilityOwner, T extends AnyCard>(
  targeting: CardTargeting<TCard, T>
): AbilityHints<TCard> => ({
  shouldUse: (game, card) => evaluateBestTarget(game, card, targeting)
});
