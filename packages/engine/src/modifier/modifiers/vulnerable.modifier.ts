import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../mixins/remove-on-destroyed';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class VulnerableModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    {
      amount,
      auraType,
      mixins
    }: {
      amount: number;
      // for auras: a type of its own, so that losing the aura takes back its stacks and nothing else
      auraType?: string;
      mixins?: ModifierMixin<MinionCard>[];
    }
  ) {
    super(auraType ?? KEYWORDS.VULNERABLE.id, game, source, {
      icon: 'icons/keyword-vulnerable',
      name: () => KEYWORDS.VULNERABLE.name.replace('X', this.stacks.toString()),
      description: () =>
        KEYWORDS.VULNERABLE.description.replace('X', this.stacks.toString()),
      isUnique: !auraType,
      stacks: amount,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.VULNERABLE),
        new RemoveOnLeaveBoardModifierMixin(game),
        new MinionInterceptorModifierMixin(game, {
          key: 'receivedDamage',
          // an attack or effect dealing no damage still deals none
          interceptor: damage => (damage > 0 ? damage + this.stacks : damage)
        }),
        ...(mixins ?? [])
      ]
    });
  }
}
