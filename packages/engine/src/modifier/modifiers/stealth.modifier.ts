import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../mixins/remove-on-destroyed';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class StealthModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    options?: { mixins: ModifierMixin<MinionCard>[] }
  ) {
    super(KEYWORDS.STEALTH.id, game, source, {
      name: KEYWORDS.STEALTH.name,
      description: KEYWORDS.STEALTH.description,
      icon: 'icons/keyword-stealth',
      isUnique: true,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.STEALTH),
        new RemoveOnLeaveBoardModifierMixin(game),
        new MinionInterceptorModifierMixin(game, {
          key: 'canBeAttacked',
          interceptor: value => {
            if (!value) return value;
            return this.target.isExhausted && this.target.isOnBoard;
          }
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canBeTargeted',
          interceptor: (value, ctx) => {
            if (!value) return value;
            if (ctx.source.isAlly(this.target)) return value;
            return this.target.isExhausted && this.target.isOnBoard;
          }
        }),
        ...(options?.mixins || [])
      ]
    });
  }
}
