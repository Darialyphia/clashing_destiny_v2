import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { Game } from '../../game/game';
import { CardInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

/**
 * Loyalty X: the card costs X more while it is Off-faction (the card applies the increase).
 * No icon yet: modifiers without one are left out of the modifier strip.
 */
export class LoyaltyModifier<T extends AnyCard> extends Modifier<T> {
  constructor(
    game: Game,
    source: AnyCard,
    options: { amount: number; mixins?: ModifierMixin<T>[] }
  ) {
    super(KEYWORDS.LOYALTY.id, game, source, {
      name: () => KEYWORDS.LOYALTY.name.replace('X', options.amount.toString()),
      description: () =>
        KEYWORDS.LOYALTY.description.replace('X', options.amount.toString()),
      isUnique: false,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.LOYALTY),
        new CardInterceptorModifierMixin(game, {
          key: 'offFactionManaCostIncrease',
          interceptor: value => value + options.amount
        }),
        ...(options.mixins ?? [])
      ]
    });
  }
}
