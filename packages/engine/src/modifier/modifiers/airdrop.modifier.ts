import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class AirdropModifier<T extends MinionCard> extends Modifier<T> {
  constructor(game: Game, source: AnyCard, options: { mixins?: ModifierMixin<T>[] } = {}) {
    super(KEYWORDS.AIRDROP.id, game, source, {
      name: KEYWORDS.AIRDROP.name,
      description: KEYWORDS.AIRDROP.description,
      isUnique: true,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.AIRDROP),
        new MinionInterceptorModifierMixin(game, {
          key: 'canBePlayedAtBattlefield',
          interceptor: () => true
        }),
        ...(options.mixins ?? [])
      ]
    });
  }
}
