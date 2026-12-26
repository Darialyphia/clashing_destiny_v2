import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class ToughModifier<T extends MinionCard> extends Modifier<T> {
  constructor(
    game: Game,
    source: AnyCard,
    options: {
      amount: number;
      // for auras and temporary effects: a type of its own, so that losing it takes back its stacks and nothing else
      auraType?: string;
      mixins?: ModifierMixin<T>[];
    }
  ) {
    super(options.auraType ?? KEYWORDS.TOUGH.id, game, source, {
      icon: 'icons/keyword-tough',
      name: () => KEYWORDS.TOUGH.name.replace('X', this.stacks.toString()),
      description: () => KEYWORDS.TOUGH.description.replace('X', this.stacks.toString()),
      isUnique: !options.auraType,
      stacks: options.amount,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.TOUGH),
        new MinionInterceptorModifierMixin(game, {
          key: 'receivedDamage',
          interceptor: damage => Math.max(0, damage - this.stacks)
        }),
        ...(options.mixins || [])
      ]
    });
  }
}
